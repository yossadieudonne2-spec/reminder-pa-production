"""
Reminder.PA — Messages Models
Message, MessageDelivery, MessageChannel, MessageTemplate
"""
import uuid
from django.db import models
from django.utils import timezone
from apps.accounts.models import User


class MessageChannel(models.TextChoices):
    EMAIL = "email", "Email"
    SMS = "sms", "SMS"
    CALL = "call", "Appel vocal"
    WHATSAPP = "whatsapp", "WhatsApp"


class MessageType(models.TextChoices):
    TEXT = "text", "Texte"
    IMAGE = "image", "Image"
    VOICE = "voice", "Voix"
    VIDEO = "video", "Vidéo"
    MIX = "mix", "Mixte"


class MessageTemplate(models.TextChoices):
    BIRTHDAY = "birthday", "Anniversaire"
    WEDDING = "wedding", "Anniversaire de mariage"
    PROMOTION = "promotion", "Promotion"
    MEETING = "meeting", "Réunion"
    CUSTOM = "custom", "Personnalisé"


class DeliveryStatus(models.TextChoices):
    PENDING = "pending", "En attente"
    SENT = "sent", "Envoyé"
    DELIVERED = "delivered", "Délivré"
    FAILED = "failed", "Échoué"
    RETRYING = "retrying", "Nouvelle tentative"


class Message(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="sent_messages")
    reminder = models.ForeignKey(
        "reminders.Reminder", on_delete=models.SET_NULL,
        null=True, blank=True, related_name="messages"
    )
    message_type = models.CharField(max_length=20, choices=MessageType.choices, default=MessageType.TEXT)
    template = models.CharField(max_length=30, choices=MessageTemplate.choices, default=MessageTemplate.CUSTOM)
    content = models.TextField()
    language = models.CharField(max_length=5, default="fr")
    tone = models.CharField(max_length=20, default="friendly")
    ai_generated = models.BooleanField(default=False)
    ai_prompt = models.TextField(blank=True)

    # Voice message
    voice_audio_url = models.URLField(blank=True)
    voice_type = models.CharField(
        max_length=20,
        choices=[("synthetic", "Voix synthétique"), ("recorded", "Enregistrement")],
        default="synthetic",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "messages"
        indexes = [models.Index(fields=["reminder"], name="idx_messages_reminder_id")]


class MessageDelivery(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name="deliveries")
    reminder = models.ForeignKey(
        "reminders.Reminder", on_delete=models.SET_NULL, null=True, related_name="deliveries"
    )
    channel = models.CharField(max_length=20, choices=MessageChannel.choices)
    recipient_email = models.EmailField(blank=True)
    recipient_phone = models.CharField(max_length=30, blank=True)
    recipient_name = models.CharField(max_length=200, blank=True)
    status = models.CharField(max_length=20, choices=DeliveryStatus.choices, default=DeliveryStatus.PENDING)
    error_message = models.TextField(blank=True)
    provider_message_id = models.CharField(max_length=100, blank=True)
    retry_count = models.IntegerField(default=0)
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "message_deliveries"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status"], name="idx_message_deliveries_status"),
            models.Index(fields=["reminder", "channel"]),
        ]
