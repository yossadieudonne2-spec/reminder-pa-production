"""
Reminder.PA — Automation Models
Bill (automatic payment), Order (automatic purchase) — Phase 2
"""
import uuid
from django.db import models
from django.utils import timezone
from apps.accounts.models import User


class BillType(models.TextChoices):
    ELECTRICITY = "electricity", "Électricité"
    WATER = "water", "Eau"
    INTERNET = "internet", "Internet"
    PHONE = "phone", "Téléphone"
    RENT = "rent", "Loyer"
    INSURANCE = "insurance", "Assurance"
    OTHER = "other", "Autre"


class Bill(models.Model):
    """Automatic recurring bill payment."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="bills")
    name = models.CharField(max_length=200)
    bill_type = models.CharField(max_length=30, choices=BillType.choices, default=BillType.OTHER)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="EUR")
    due_day = models.IntegerField(help_text="Day of month for payment (1-28)")
    next_payment_date = models.DateField(db_index=True)
    stripe_payment_method_id = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    last_paid_at = models.DateTimeField(null=True, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "bills"
        indexes = [models.Index(fields=["owner", "next_payment_date"], name="idx_bills_user_due_date")]

    def __str__(self):
        return f"{self.name} — {self.amount}{self.currency}"


class BillPaymentLog(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bill = models.ForeignKey(Bill, on_delete=models.CASCADE, related_name="payment_logs")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20,
        choices=[("success", "Réussi"), ("failed", "Échoué"), ("pending", "En attente")],
    )
    stripe_payment_intent_id = models.CharField(max_length=100, blank=True)
    executed_at = models.DateTimeField(auto_now_add=True)
    error_message = models.TextField(blank=True)

    class Meta:
        db_table = "bill_payment_logs"
        ordering = ["-executed_at"]


class OrderStatus(models.TextChoices):
    PENDING = "pending", "En attente"
    CONFIRMED = "confirmed", "Confirmé"
    PROCESSING = "processing", "En cours"
    SHIPPED = "shipped", "Expédié"
    DELIVERED = "delivered", "Livré"
    CANCELLED = "cancelled", "Annulé"
    FAILED = "failed", "Échoué"


class Order(models.Model):
    """Automatic scheduled purchase (gift, groceries, flowers…)."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="orders")
    reminder = models.ForeignKey(
        "reminders.Reminder", on_delete=models.SET_NULL, null=True, blank=True, related_name="orders"
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    provider = models.CharField(max_length=100, blank=True, help_text="Amazon, Interflora, etc.")
    provider_product_url = models.URLField(blank=True)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3, default="EUR")
    delivery_address = models.TextField(blank=True)
    scheduled_delivery_at = models.DateTimeField(db_index=True)
    status = models.CharField(
        max_length=20, choices=OrderStatus.choices, default=OrderStatus.PENDING
    )
    tracking_number = models.CharField(max_length=100, blank=True)
    tracking_url = models.URLField(blank=True)
    stripe_payment_intent_id = models.CharField(max_length=100, blank=True)
    notes = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    executed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "orders"
        indexes = [models.Index(fields=["owner", "status"], name="idx_orders_user_status")]

    def __str__(self):
        return f"{self.title} — {self.scheduled_delivery_at:%Y-%m-%d}"
