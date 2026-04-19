"""Reminder.PA — Celery Configuration"""
import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("reminder_pa")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# ─── Periodic tasks ───────────────────────────────────────────
app.conf.beat_schedule = {
    # Check every minute for due reminders
    "dispatch-due-reminders": {
        "task": "apps.reminders.tasks.dispatch_due_reminders",
        "schedule": crontab(minute="*"),
    },
    # Process scheduled payments daily at 00:05
    "process-scheduled-payments": {
        "task": "apps.automation.tasks.process_scheduled_payments",
        "schedule": crontab(hour=0, minute=5),
    },
    # Process scheduled orders daily at 00:10
    "process-scheduled-orders": {
        "task": "apps.automation.tasks.process_scheduled_orders",
        "schedule": crontab(hour=0, minute=10),
    },
    # Feed updates every 30 minutes
    "refresh-feeds": {
        "task": "apps.feeds.tasks.refresh_all_feeds",
        "schedule": crontab(minute="*/30"),
    },
    # Retry failed deliveries every 15 minutes
    "retry-failed-deliveries": {
        "task": "apps.messages.tasks.retry_failed_deliveries",
        "schedule": crontab(minute="*/15"),
    },
    # Cleanup expired tokens daily
    "cleanup-tokens": {
        "task": "apps.accounts.tasks.cleanup_expired_tokens",
        "schedule": crontab(hour=3, minute=0),
    },
}
