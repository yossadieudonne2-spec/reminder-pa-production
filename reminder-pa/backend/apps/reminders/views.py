"""Reminder.PA — Reminders Views & Serializers"""
from rest_framework import generics, permissions, serializers, filters
from rest_framework.response import Response
from rest_framework.views import APIView
from django_filters.rest_framework import DjangoFilterBackend
from django.utils import timezone
from django.urls import path

from .models import Reminder, ReminderRecipient, ReminderStatus


# ════════════════════════════════════════════════════
# SERIALIZERS
# ════════════════════════════════════════════════════

class ReminderRecipientSerializer(serializers.ModelSerializer):
    class Meta:
        model = ReminderRecipient
        fields = ["id", "user", "contact", "email", "phone", "name"]


class ReminderSerializer(serializers.ModelSerializer):
    recipients = ReminderRecipientSerializer(many=True, read_only=True)
    owner_name = serializers.CharField(source="owner.full_name", read_only=True)

    class Meta:
        model = Reminder
        fields = [
            "id", "title", "description", "reminder_type",
            "scheduled_at", "timezone", "status", "priority",
            "advance_notice_minutes", "channels",
            "ai_message", "ai_tone", "ai_language",
            "has_automation", "automation_type",
            "is_recurring", "recurrence_frequency", "next_occurrence",
            "recipients", "owner_name",
            "created_at", "updated_at", "sent_at",
        ]
        read_only_fields = ["id", "status", "next_occurrence", "sent_at", "created_at", "updated_at"]


class ReminderCreateSerializer(serializers.ModelSerializer):
    recipients_data = serializers.ListField(child=serializers.DictField(), write_only=True, required=False)

    class Meta:
        model = Reminder
        fields = [
            "title", "description", "reminder_type",
            "scheduled_at", "timezone", "priority",
            "advance_notice_minutes", "channels",
            "ai_message", "ai_tone", "ai_language",
            "has_automation", "automation_type", "automation_ref",
            "is_recurring", "recurrence_frequency",
            "recipients_data",
        ]

    def validate_channels(self, value):
        user = self.context["request"].user
        premium_channels = {"sms", "call", "whatsapp"}
        for ch in value:
            if ch in premium_channels and not user.is_premium:
                raise serializers.ValidationError(
                    f"Le canal '{ch}' est réservé aux utilisateurs Premium."
                )
        return value

    def validate_scheduled_at(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError("La date doit être dans le futur.")
        return value

    def create(self, validated_data):
        recipients_data = validated_data.pop("recipients_data", [])
        reminder = Reminder.objects.create(**validated_data)

        for r in recipients_data:
            ReminderRecipient.objects.create(
                reminder=reminder,
                user_id=r.get("user_id"),
                contact_id=r.get("contact_id"),
                email=r.get("email", ""),
                phone=r.get("phone", ""),
                name=r.get("name", ""),
            )

        # Always add owner as recipient if no recipients
        if not recipients_data:
            ReminderRecipient.objects.create(
                reminder=reminder,
                user=reminder.owner,
                name=reminder.owner.full_name,
                email=reminder.owner.email,
                phone=reminder.owner.phone,
            )

        return reminder


# ════════════════════════════════════════════════════
# VIEWS
# ════════════════════════════════════════════════════

class ReminderListCreateView(generics.ListCreateAPIView):
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["status", "reminder_type", "is_recurring"]
    search_fields = ["title", "description"]
    ordering_fields = ["scheduled_at", "created_at", "priority"]
    ordering = ["scheduled_at"]

    def get_queryset(self):
        return (
            self.request.user.reminders
            .prefetch_related("recipients")
            .all()
        )

    def get_serializer_class(self):
        if self.request.method == "POST":
            return ReminderCreateSerializer
        return ReminderSerializer

    def perform_create(self, serializer):
        user = self.request.user
        # Check reminder limit for free users
        if not user.is_premium:
            count = user.reminders.filter(status=ReminderStatus.ACTIVE).count()
            if count >= 5:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied("Limite de 5 rappels atteinte. Passez à Premium.")
        serializer.save(owner=user)


class ReminderDetailView(generics.RetrieveUpdateDestroyAPIView):
    def get_queryset(self):
        return self.request.user.reminders.prefetch_related("recipients")

    def get_serializer_class(self):
        if self.request.method in ["PUT", "PATCH"]:
            return ReminderCreateSerializer
        return ReminderSerializer

    def perform_destroy(self, instance):
        instance.status = ReminderStatus.CANCELLED
        instance.save(update_fields=["status"])


class UpcomingRemindersView(generics.ListAPIView):
    serializer_class = ReminderSerializer

    def get_queryset(self):
        now = timezone.now()
        return (
            self.request.user.reminders
            .filter(status=ReminderStatus.ACTIVE, scheduled_at__gte=now)
            .order_by("scheduled_at")[:10]
        )


class ReminderAIGenerateView(APIView):
    """Trigger async AI message generation for a reminder."""

    def post(self, request, pk):
        try:
            reminder = request.user.reminders.get(pk=pk)
        except Reminder.DoesNotExist:
            return Response({"error": "Rappel introuvable."}, status=404)

        tone = request.data.get("tone", request.user.default_ai_tone)
        language = request.data.get("language", request.user.language)
        recipient_name = request.data.get("recipient_name", "")

        from apps.messages.tasks import generate_ai_message
        generate_ai_message.apply_async(
            kwargs={
                "reminder_id": str(reminder.id),
                "event_type": reminder.reminder_type,
                "tone": tone,
                "language": language,
                "recipient_name": recipient_name,
            },
            queue="notifications",
        )

        return Response({"status": "generating", "reminder_id": str(reminder.id)})


# ════════════════════════════════════════════════════
# URLS
# ════════════════════════════════════════════════════

urlpatterns = [
    path("", ReminderListCreateView.as_view(), name="reminder-list"),
    path("<uuid:pk>/", ReminderDetailView.as_view(), name="reminder-detail"),
    path("upcoming/", UpcomingRemindersView.as_view(), name="upcoming-reminders"),
    path("<uuid:pk>/generate-ai/", ReminderAIGenerateView.as_view(), name="reminder-generate-ai"),
]
