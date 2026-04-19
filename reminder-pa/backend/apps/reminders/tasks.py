"""
Reminder.PA — Reminder Celery Tasks
Core task: dispatch due reminders every minute via Celery Beat
"""
import logging
from celery import shared_task
from django.utils import timezone
from django.db import transaction

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def dispatch_due_reminders(self):
    """
    Runs every minute. Finds all active reminders due in the next
    minute and dispatches notification tasks per channel.
    """
    from .models import Reminder, ReminderStatus, RecurrenceFrequency
    from apps.messages.tasks import (
        send_email_notification,
        send_sms_notification,
        send_voice_call,
        send_whatsapp_notification,
    )

    now = timezone.now()
    window_end = now + timezone.timedelta(minutes=1)

    due_reminders = Reminder.objects.filter(
        status=ReminderStatus.ACTIVE,
        scheduled_at__gte=now,
        scheduled_at__lt=window_end,
    ).prefetch_related("recipients").select_related("owner")

    dispatched = 0
    for reminder in due_reminders:
        try:
            with transaction.atomic():
                recipients = reminder.recipients.all()

                for recipient in recipients:
                    for channel in reminder.channels:
                        if channel == "email":
                            email = recipient.get_email()
                            if email:
                                send_email_notification.apply_async(
                                    kwargs={
                                        "reminder_id": str(reminder.id),
                                        "recipient_email": email,
                                        "recipient_name": recipient.get_name(),
                                    },
                                    queue="notifications",
                                )
                        elif channel == "sms" and reminder.owner.is_premium:
                            phone = recipient.get_phone()
                            if phone:
                                send_sms_notification.apply_async(
                                    kwargs={
                                        "reminder_id": str(reminder.id),
                                        "recipient_phone": phone,
                                        "recipient_name": recipient.get_name(),
                                    },
                                    queue="notifications",
                                )
                        elif channel == "call" and reminder.owner.is_premium:
                            phone = recipient.get_phone()
                            if phone:
                                send_voice_call.apply_async(
                                    kwargs={
                                        "reminder_id": str(reminder.id),
                                        "recipient_phone": phone,
                                    },
                                    queue="notifications",
                                )
                        elif channel == "whatsapp" and reminder.owner.is_premium:
                            phone = recipient.get_phone()
                            if phone:
                                send_whatsapp_notification.apply_async(
                                    kwargs={
                                        "reminder_id": str(reminder.id),
                                        "recipient_phone": phone,
                                    },
                                    queue="notifications",
                                )

                # Update status
                if reminder.is_recurring:
                    next_occ = reminder.compute_next_occurrence()
                    if next_occ:
                        reminder.scheduled_at = next_occ
                        reminder.next_occurrence = next_occ
                        reminder.save(update_fields=["scheduled_at", "next_occurrence", "updated_at"])
                else:
                    reminder.status = ReminderStatus.SENT
                    reminder.sent_at = now
                    reminder.save(update_fields=["status", "sent_at", "updated_at"])

                dispatched += 1
                logger.info(f"Dispatched reminder {reminder.id}: {reminder.title}")

        except Exception as exc:
            logger.error(f"Failed to dispatch reminder {reminder.id}: {exc}")
            reminder.status = ReminderStatus.FAILED
            reminder.save(update_fields=["status"])

    logger.info(f"Dispatch cycle complete: {dispatched} reminders processed.")
    return {"dispatched": dispatched}


@shared_task
def schedule_reminder(reminder_id: str):
    """Force-trigger a specific reminder immediately."""
    from .models import Reminder, ReminderStatus
    try:
        reminder = Reminder.objects.get(id=reminder_id, status=ReminderStatus.ACTIVE)
        dispatch_due_reminders.apply_async()
    except Reminder.DoesNotExist:
        logger.warning(f"Reminder {reminder_id} not found.")
