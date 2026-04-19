"""
Reminder.PA — Reminders Models
Reminder, ReminderType, ReminderRecurrence, ReminderRecipient
"""
import uuid
from django.db import models
from django.utils import timezone
from apps.accounts.models import User


class ReminderType(models.TextChoices):
    BIRTHDAY = "birthday", "Anniversaire"
    WEDDING_ANNIVERSARY = "wedding_anniversary", "Anniversaire de mariage"
    MEETING = "meeting", "Réunion"
    BILL = "bill", "Facture"
    MEDICAL = "medical", "Médical"
    EXAM = "exam", "Examen"
    ORDER = "order", "Commande"
    CHURCH = "church", "Église"
    SPORT = "sport", "Sport"
    OTHER = "other", "Autre"


class RecurrenceFrequency(models.TextChoices):
    NONE = "none", "Aucune"
    DAILY = "daily", "Quotidien"
    WEEKLY = "weekly", "Hebdomadaire"
    MONTHLY = "monthly", "Mensuel"
    YEARLY = "yearly", "Annuel"


class ReminderStatus(models.TextChoices):
    DRAFT = "draft", "Brouillon"
    ACTIVE = "active", "Actif"
    SENT = "sent", "Envoyé"
    FAILED = "failed", "Échoué"
    CANCELLED = "cancelled", "Annulé"


class Reminder(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="reminders", db_index=True
    )
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    reminder_type = models.CharField(
        max_length=30, choices=ReminderType.choices, default=ReminderType.OTHER
    )
    scheduled_at = models.DateTimeField(db_index=True)
    timezone = models.CharField(max_length=50, default="Europe/Paris")
    status = models.CharField(
        max_length=20, choices=ReminderStatus.choices, default=ReminderStatus.ACTIVE
    )
    priority = models.CharField(
        max_length=10,
        choices=[("high", "Haute"), ("normal", "Normale"), ("low", "Basse")],
        default="normal",
    )

    # Pre-notification (e.g., 1 day before)
    advance_notice_minutes = models.IntegerField(default=1440)  # 24h

    # Channels (JSON list: ["email","sms","call","whatsapp"])
    channels = models.JSONField(default=list)

    # AI-generated message
    ai_message = models.TextField(blank=True)
    ai_tone = models.CharField(max_length=20, blank=True)
    ai_language = models.CharField(max_length=5, blank=True)

    # Automation
    has_automation = models.BooleanField(default=False)
    automation_type = models.CharField(max_length=30, blank=True)
    automation_ref = models.CharField(max_length=100, blank=True)

    # Recurrence
    is_recurring = models.BooleanField(default=False)
    recurrence_frequency = models.CharField(
        max_length=20,
        choices=RecurrenceFrequency.choices,
        default=RecurrenceFrequency.NONE,
    )

    # Next occurrence (for recurring reminders)
    next_occurrence = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "reminders"
        ordering = ["scheduled_at"]
        indexes = [
            models.Index(fields=["owner", "status", "scheduled_at"], name="idx_rem_owner_sched"),
            models.Index(fields=["status", "scheduled_at"]),
            models.Index(fields=["is_recurring"]),
        ]

    def __str__(self):
        return f"{self.title} — {self.scheduled_at:%Y-%m-%d %H:%M}"

    def compute_next_occurrence(self):
        from dateutil.relativedelta import relativedelta
        base = self.scheduled_at
        freq = self.recurrence_frequency
        if freq == RecurrenceFrequency.DAILY:
            return base + timezone.timedelta(days=1)
        elif freq == RecurrenceFrequency.WEEKLY:
            return base + timezone.timedelta(weeks=1)
        elif freq == RecurrenceFrequency.MONTHLY:
            return base + relativedelta(months=1)
        elif freq == RecurrenceFrequency.YEARLY:
            return base + relativedelta(years=1)
        return None


class ReminderRecipient(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reminder = models.ForeignKey(
        Reminder, on_delete=models.CASCADE, related_name="recipients"
    )
    # Either a registered user or a contact (or manual email/phone)
    user = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="received_reminders"
    )
    contact = models.ForeignKey(
        "contacts.Contact", on_delete=models.SET_NULL, null=True, blank=True, related_name="reminder_recipients"
    )
    # Manual entry
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    name = models.CharField(max_length=200, blank=True)

    class Meta:
        db_table = "reminder_recipients"

    def get_email(self):
        if self.user:
            return self.user.email
        if self.contact:
            return self.contact.email
        return self.email

    def get_phone(self):
        if self.user:
            return self.user.phone
        if self.contact:
            return self.contact.phone
        return self.phone

    def get_name(self):
        if self.user:
            return self.user.full_name
        if self.contact:
            return self.contact.full_name
        return self.name
