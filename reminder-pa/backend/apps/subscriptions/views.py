"""Reminder.PA — Subscriptions Views"""
import stripe
import logging
from django.conf import settings
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from rest_framework import generics, status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Plan, Subscription, Payment, handle_stripe_webhook
from .serializers import PlanSerializer, SubscriptionSerializer, PaymentSerializer

stripe.api_key = settings.STRIPE_SECRET_KEY
logger = logging.getLogger(__name__)


class PlanListView(generics.ListAPIView):
    serializer_class = PlanSerializer
    permission_classes = [permissions.AllowAny]
    queryset = Plan.objects.filter(is_active=True).order_by("price_monthly")


class SubscriptionDetailView(generics.RetrieveAPIView):
    serializer_class = SubscriptionSerializer

    def get_object(self):
        return self.request.user.subscriptions.filter(status="active").order_by("-created_at").first()


class PaymentHistoryView(generics.ListAPIView):
    serializer_class = PaymentSerializer

    def get_queryset(self):
        return self.request.user.payments.order_by("-created_at")[:24]


class CreateCheckoutSessionView(APIView):
    """Create a Stripe Checkout session for subscription."""

    def post(self, request):
        plan_type = request.data.get("plan_type")
        try:
            plan = Plan.objects.get(plan_type=plan_type, is_active=True)
        except Plan.DoesNotExist:
            return Response({"error": "Plan non trouvé."}, status=400)

        if not plan.stripe_price_id:
            return Response({"error": "Plan non disponible."}, status=400)

        user = request.user

        # Create or retrieve Stripe customer
        if not user.stripe_customer_id:
            customer = stripe.Customer.create(
                email=user.email,
                name=user.full_name,
                metadata={"user_id": str(user.id)},
            )
            user.stripe_customer_id = customer.id
            user.save(update_fields=["stripe_customer_id"])

        session = stripe.checkout.Session.create(
            customer=user.stripe_customer_id,
            payment_method_types=["card"],
            line_items=[{"price": plan.stripe_price_id, "quantity": 1}],
            mode="subscription",
            success_url=f"{settings.FRONTEND_URL}/subscription/success?session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{settings.FRONTEND_URL}/subscription",
            metadata={"user_id": str(user.id), "plan_type": plan_type},
        )

        return Response({"checkout_url": session.url, "session_id": session.id})


class CancelSubscriptionView(APIView):
    def post(self, request):
        sub = request.user.subscriptions.filter(status="active").first()
        if not sub or not sub.stripe_subscription_id:
            return Response({"error": "Aucun abonnement actif."}, status=400)

        stripe.Subscription.modify(
            sub.stripe_subscription_id, cancel_at_period_end=True
        )
        sub.cancel_at_period_end = True
        sub.save(update_fields=["cancel_at_period_end"])
        return Response({"message": "Abonnement annulé à la fin de la période."})


class CustomerPortalView(APIView):
    """Redirect to Stripe Customer Portal for billing management."""

    def post(self, request):
        if not request.user.stripe_customer_id:
            return Response({"error": "Aucun compte Stripe."}, status=400)

        session = stripe.billing_portal.Session.create(
            customer=request.user.stripe_customer_id,
            return_url=f"{settings.FRONTEND_URL}/subscription",
        )
        return Response({"portal_url": session.url})


@method_decorator(csrf_exempt, name="dispatch")
class StripeWebhookView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        payload = request.body
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE")

        try:
            event = stripe.Webhook.construct_event(
                payload, sig_header, settings.STRIPE_WEBHOOK_SECRET
            )
        except stripe.error.SignatureVerificationError:
            logger.warning("Invalid Stripe webhook signature")
            return Response({"error": "Invalid signature."}, status=400)
        except ValueError:
            return Response({"error": "Invalid payload."}, status=400)

        handle_stripe_webhook(event)
        return Response({"received": True})
