"""
Reminder.PA — Subscriptions Models
Plan, Subscription, Payment + Stripe Webhook
"""
import uuid
import logging
import stripe
from django.db import models
from django.conf import settings
from django.utils import timezone
from apps.accounts.models import User

logger = logging.getLogger(__name__)

stripe.api_key = settings.STRIPE_SECRET_KEY


class PlanType(models.TextChoices):
    FREE = "free", "Gratuit"
    PREMIUM_PERSONAL = "premium_personal", "Premium Personnel"
    PREMIUM_ORG = "premium_org", "Premium Organisation"
    PREMIUM_ENTERPRISE = "premium_enterprise", "Premium Entreprise"


class Plan(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    plan_type = models.CharField(max_length=30, choices=PlanType.choices, unique=True)
    name = models.CharField(max_length=100)
    price_monthly = models.DecimalField(max_digits=8, decimal_places=2)
    stripe_price_id = models.CharField(max_length=100, blank=True)
    features = models.JSONField(default=dict)
    max_reminders = models.IntegerField(default=5)
    max_sms_per_month = models.IntegerField(default=0)
    has_ai = models.BooleanField(default=False)
    has_sms = models.BooleanField(default=False)
    has_calls = models.BooleanField(default=False)
    has_automation = models.BooleanField(default=False)
    has_assistant = models.BooleanField(default=False)
    has_organizations = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "plans"

    def __str__(self):
        return self.name


class Subscription(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="subscriptions")
    plan = models.ForeignKey(Plan, on_delete=models.PROTECT)
    stripe_subscription_id = models.CharField(max_length=100, blank=True, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=[
            ("active", "Actif"),
            ("past_due", "Paiement en retard"),
            ("cancelled", "Annulé"),
            ("trialing", "Essai"),
            ("incomplete", "Incomplet"),
        ],
        default="active",
    )
    current_period_start = models.DateTimeField()
    current_period_end = models.DateTimeField()
    cancel_at_period_end = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    cancelled_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "subscriptions"
        indexes = [models.Index(fields=["user", "status"], name="idx_subscriptions_user_status")]


class Payment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="payments")
    subscription = models.ForeignKey(Subscription, on_delete=models.SET_NULL, null=True, blank=True)
    stripe_payment_intent_id = models.CharField(max_length=100, blank=True)
    stripe_invoice_id = models.CharField(max_length=100, blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="EUR")
    status = models.CharField(
        max_length=20,
        choices=[
            ("succeeded", "Réussi"),
            ("pending", "En attente"),
            ("failed", "Échoué"),
            ("refunded", "Remboursé"),
        ],
    )
    description = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "payments"
        ordering = ["-created_at"]


def handle_stripe_webhook(event):
    """Process Stripe webhook events."""
    event_type = event["type"]

    if event_type == "checkout.session.completed":
        session = event["data"]["object"]
        _handle_checkout_completed(session)

    elif event_type == "invoice.payment_succeeded":
        invoice = event["data"]["object"]
        _handle_invoice_paid(invoice)

    elif event_type == "invoice.payment_failed":
        invoice = event["data"]["object"]
        _handle_invoice_failed(invoice)

    elif event_type == "customer.subscription.deleted":
        sub = event["data"]["object"]
        _handle_subscription_cancelled(sub)

    elif event_type == "customer.subscription.updated":
        sub = event["data"]["object"]
        _handle_subscription_updated(sub)


def _handle_checkout_completed(session):
    try:
        user = User.objects.get(stripe_customer_id=session["customer"])
        stripe_sub = stripe.Subscription.retrieve(session["subscription"])
        price_id = stripe_sub["items"]["data"][0]["price"]["id"]
        plan = Plan.objects.get(stripe_price_id=price_id)

        sub, _ = Subscription.objects.update_or_create(
            stripe_subscription_id=stripe_sub["id"],
            defaults={
                "user": user,
                "plan": plan,
                "status": "active",
                "current_period_start": timezone.datetime.fromtimestamp(
                    stripe_sub["current_period_start"], tz=timezone.utc
                ),
                "current_period_end": timezone.datetime.fromtimestamp(
                    stripe_sub["current_period_end"], tz=timezone.utc
                ),
            },
        )
        user.is_premium = True
        user.save(update_fields=["is_premium"])
        logger.info(f"Subscription activated for user {user.email}")
    except Exception as e:
        logger.error(f"checkout.session.completed error: {e}")


def _handle_invoice_paid(invoice):
    try:
        user = User.objects.get(stripe_customer_id=invoice["customer"])
        Payment.objects.create(
            user=user,
            stripe_invoice_id=invoice["id"],
            amount=invoice["amount_paid"] / 100,
            currency=invoice["currency"].upper(),
            status="succeeded",
            description=f"Abonnement Reminder.PA",
        )
    except Exception as e:
        logger.error(f"invoice.payment_succeeded error: {e}")


def _handle_invoice_failed(invoice):
    try:
        user = User.objects.get(stripe_customer_id=invoice["customer"])
        sub = Subscription.objects.filter(
            stripe_subscription_id=invoice.get("subscription"), user=user
        ).first()
        if sub:
            sub.status = "past_due"
            sub.save(update_fields=["status"])
    except Exception as e:
        logger.error(f"invoice.payment_failed error: {e}")


def _handle_subscription_cancelled(stripe_sub):
    try:
        sub = Subscription.objects.get(stripe_subscription_id=stripe_sub["id"])
        sub.status = "cancelled"
        sub.cancelled_at = timezone.now()
        sub.save(update_fields=["status", "cancelled_at"])
        sub.user.is_premium = False
        sub.user.save(update_fields=["is_premium"])
    except Exception as e:
        logger.error(f"subscription.deleted error: {e}")


def _handle_subscription_updated(stripe_sub):
    try:
        sub = Subscription.objects.get(stripe_subscription_id=stripe_sub["id"])
        sub.status = stripe_sub["status"]
        sub.cancel_at_period_end = stripe_sub["cancel_at_period_end"]
        sub.save(update_fields=["status", "cancel_at_period_end"])
    except Exception as e:
        logger.error(f"subscription.updated error: {e}")
