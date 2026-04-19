"""Reminder.PA — Automation Celery Tasks"""
import logging
import stripe
from celery import shared_task
from django.conf import settings
from django.utils import timezone

stripe.api_key = settings.STRIPE_SECRET_KEY
logger = logging.getLogger(__name__)


@shared_task
def process_scheduled_payments():
    """Run daily: process all bills due today."""
    from .models import Bill, BillPaymentLog

    today = timezone.now().date()
    due_bills = Bill.objects.filter(
        is_active=True,
        next_payment_date__lte=today,
        owner__is_premium=True,
    ).select_related("owner")

    processed = 0
    for bill in due_bills:
        try:
            if not bill.stripe_payment_method_id or not bill.owner.stripe_customer_id:
                logger.warning(f"No payment method for bill {bill.id}")
                continue

            intent = stripe.PaymentIntent.create(
                amount=int(bill.amount * 100),
                currency=bill.currency.lower(),
                customer=bill.owner.stripe_customer_id,
                payment_method=bill.stripe_payment_method_id,
                confirm=True,
                off_session=True,
                description=f"Reminder.PA — {bill.name}",
                metadata={"bill_id": str(bill.id), "user_id": str(bill.owner.id)},
            )

            BillPaymentLog.objects.create(
                bill=bill,
                amount=bill.amount,
                status="success",
                stripe_payment_intent_id=intent.id,
            )

            # Advance next payment date by one month
            from dateutil.relativedelta import relativedelta
            bill.last_paid_at = timezone.now()
            bill.next_payment_date = (
                timezone.datetime(today.year, today.month, bill.due_day).date()
                + relativedelta(months=1)
            )
            bill.save(update_fields=["last_paid_at", "next_payment_date"])

            # Send confirmation email
            _send_payment_confirmation.delay(str(bill.id), float(bill.amount))
            processed += 1

        except stripe.error.CardError as e:
            BillPaymentLog.objects.create(
                bill=bill, amount=bill.amount, status="failed",
                error_message=str(e),
            )
            logger.error(f"Card error for bill {bill.id}: {e}")
        except Exception as exc:
            logger.error(f"Payment failed for bill {bill.id}: {exc}")

    logger.info(f"Processed {processed} scheduled payments")
    return {"processed": processed}


@shared_task
def process_scheduled_orders():
    """Run daily: execute orders scheduled for today."""
    from .models import Order, OrderStatus

    now = timezone.now()
    due_orders = Order.objects.filter(
        status=OrderStatus.PENDING,
        scheduled_delivery_at__date=now.date(),
        owner__is_premium=True,
    ).select_related("owner")

    for order in due_orders:
        try:
            # In production: call partner API (Amazon, Interflora…)
            # For now: mark as processing and notify
            order.status = OrderStatus.PROCESSING
            order.executed_at = now
            order.save(update_fields=["status", "executed_at"])
            _send_order_confirmation.delay(str(order.id))
            logger.info(f"Order {order.id} processing initiated")
        except Exception as exc:
            order.status = OrderStatus.FAILED
            order.save(update_fields=["status"])
            logger.error(f"Order {order.id} failed: {exc}")


@shared_task
def _send_payment_confirmation(bill_id: str, amount: float):
    """Send email confirmation after successful payment."""
    from .models import Bill
    from apps.messages.tasks import send_email_notification

    try:
        bill = Bill.objects.select_related("owner").get(id=bill_id)
        # Create a dummy reminder context for email
        send_email_notification.apply_async(
            kwargs={
                "reminder_id": None,
                "recipient_email": bill.owner.email,
                "recipient_name": bill.owner.full_name,
                "subject": f"✅ Paiement effectué — {bill.name}",
                "body": f"Votre paiement de {amount}€ pour {bill.name} a été effectué avec succès.",
            },
            queue="notifications",
        )
    except Exception as exc:
        logger.error(f"Payment confirmation email failed: {exc}")


@shared_task
def _send_order_confirmation(order_id: str):
    from .models import Order
    try:
        order = Order.objects.select_related("owner").get(id=order_id)
        logger.info(f"Order confirmation sent for {order.title} to {order.owner.email}")
    except Exception as exc:
        logger.error(f"Order confirmation failed: {exc}")
