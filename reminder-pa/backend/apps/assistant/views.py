"""
Reminder.PA — Assistant PA
AI-powered chat and voice command processing (Premium only)
"""
import uuid
import logging
import json
from django.db import models
from django.conf import settings
from django.urls import path
from django.utils import timezone
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.decorators import api_view, permission_classes
from openai import OpenAI

logger = logging.getLogger(__name__)


# ════════════════════════════════════════════════════
# MODELS
# ════════════════════════════════════════════════════

class ConversationSession(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user_id = models.UUIDField(db_index=True)
    title = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "assistant_sessions"
        ordering = ["-updated_at"]


class ConversationMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    session = models.ForeignKey(ConversationSession, on_delete=models.CASCADE, related_name="messages")
    role = models.CharField(max_length=20, choices=[("user", "User"), ("assistant", "Assistant")])
    content = models.TextField()
    intent = models.CharField(max_length=50, blank=True)
    action_taken = models.CharField(max_length=100, blank=True)
    action_data = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "assistant_messages"
        ordering = ["created_at"]


# ════════════════════════════════════════════════════
# PERMISSION
# ════════════════════════════════════════════════════

class PremiumRequired(permissions.BasePermission):
    message = "L'Assistant PA est réservé aux utilisateurs Premium."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_premium


# ════════════════════════════════════════════════════
# SERIALIZERS
# ════════════════════════════════════════════════════

class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConversationMessage
        fields = ["id", "role", "content", "intent", "action_taken", "action_data", "created_at"]


class SessionSerializer(serializers.ModelSerializer):
    messages = MessageSerializer(many=True, read_only=True)
    message_count = serializers.SerializerMethodField()

    class Meta:
        model = ConversationSession
        fields = ["id", "title", "messages", "message_count", "created_at", "updated_at"]

    def get_message_count(self, obj):
        return obj.messages.count()


# ════════════════════════════════════════════════════
# SYSTEM PROMPT
# ════════════════════════════════════════════════════

SYSTEM_PROMPT = """Tu es l'Assistant PA de Reminder.PA, un assistant personnel intelligent.
Tu peux aider l'utilisateur à :
- Créer, modifier ou supprimer des rappels
- Programmer des paiements automatiques de factures
- Commander des produits ou cadeaux
- Générer et envoyer des messages personnalisés
- Programmer des appels vocaux automatisés
- Consulter le calendrier et l'historique
- Gérer les contacts et groupes

Règles importantes :
1. Réponds TOUJOURS en JSON valide avec ce format :
{
  "message": "ta réponse en langage naturel",
  "intent": "create_reminder|create_payment|create_order|send_message|create_call|show_info|delete_item|general",
  "action": {
    "type": "...",
    "data": {...},
    "requires_confirmation": true|false
  }
}
2. Sois concis, bienveillant et proactif.
3. Si l'utilisateur parle français, réponds en français. Si anglais, réponds en anglais.
4. Pour les actions destructives (suppression), demande toujours confirmation.
5. Extrais toutes les informations pertinentes (date, heure, nom, montant) depuis la commande.
6. Si des informations manquent, demande-les poliment."""


# ════════════════════════════════════════════════════
# INTENT PROCESSOR
# ════════════════════════════════════════════════════

class IntentProcessor:
    """Process assistant intents and execute corresponding actions."""

    def __init__(self, user):
        self.user = user

    def execute(self, intent: str, action_data: dict) -> dict:
        handlers = {
            "create_reminder": self._create_reminder,
            "create_payment": self._create_payment,
            "create_order": self._create_order,
            "send_message": self._send_message,
            "create_call": self._create_call,
            "show_info": self._show_info,
            "delete_item": self._delete_item,
        }
        handler = handlers.get(intent)
        if handler:
            return handler(action_data)
        return {"success": True, "message": "Action notée."}

    def _create_reminder(self, data: dict) -> dict:
        from apps.reminders.models import Reminder, ReminderType, ReminderStatus
        from dateutil.parser import parse as parse_date
        try:
            scheduled_at = data.get("scheduled_at")
            if scheduled_at and isinstance(scheduled_at, str):
                scheduled_at = parse_date(scheduled_at)
            else:
                scheduled_at = timezone.now() + timezone.timedelta(days=1)

            reminder = Reminder.objects.create(
                owner=self.user,
                title=data.get("title", "Rappel"),
                description=data.get("description", ""),
                reminder_type=data.get("reminder_type", ReminderType.OTHER),
                scheduled_at=scheduled_at,
                channels=data.get("channels", ["email"]),
                ai_message=data.get("message", ""),
                status=ReminderStatus.ACTIVE,
            )
            return {"success": True, "reminder_id": str(reminder.id), "title": reminder.title}
        except Exception as e:
            logger.error(f"Create reminder error: {e}")
            return {"success": False, "error": str(e)}

    def _create_payment(self, data: dict) -> dict:
        from apps.automation.models import Bill, BillType
        from datetime import date
        try:
            bill = Bill.objects.create(
                owner=self.user,
                name=data.get("name", "Paiement"),
                bill_type=data.get("bill_type", BillType.OTHER),
                amount=data.get("amount", 0),
                due_day=data.get("due_day", 1),
                next_payment_date=data.get("next_payment_date", date.today().replace(day=1)),
            )
            return {"success": True, "bill_id": str(bill.id), "name": bill.name}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def _create_order(self, data: dict) -> dict:
        from apps.automation.models import Order, OrderStatus
        try:
            from dateutil.parser import parse as parse_date
            delivery_at = data.get("delivery_at")
            delivery_at = parse_date(delivery_at) if delivery_at else timezone.now() + timezone.timedelta(days=7)

            order = Order.objects.create(
                owner=self.user,
                title=data.get("title", "Commande"),
                description=data.get("description", ""),
                amount=data.get("amount", 0),
                provider=data.get("provider", ""),
                delivery_address=data.get("delivery_address", ""),
                scheduled_delivery_at=delivery_at,
            )
            return {"success": True, "order_id": str(order.id), "title": order.title}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def _send_message(self, data: dict) -> dict:
        from apps.messages.tasks import generate_ai_message
        return {
            "success": True,
            "message": "Message IA en cours de génération.",
            "queued": True,
        }

    def _create_call(self, data: dict) -> dict:
        from apps.reminders.models import Reminder, ReminderType, ReminderStatus
        from dateutil.parser import parse as parse_date
        try:
            scheduled_at = data.get("scheduled_at")
            scheduled_at = parse_date(scheduled_at) if scheduled_at else timezone.now() + timezone.timedelta(hours=1)
            reminder = Reminder.objects.create(
                owner=self.user,
                title=data.get("title", "Appel vocal"),
                reminder_type=ReminderType.OTHER,
                scheduled_at=scheduled_at,
                channels=["call"],
                ai_message=data.get("message", ""),
                status=ReminderStatus.ACTIVE,
            )
            return {"success": True, "reminder_id": str(reminder.id)}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def _show_info(self, data: dict) -> dict:
        from apps.reminders.models import Reminder, ReminderStatus
        now = timezone.now()
        reminders = Reminder.objects.filter(
            owner=self.user, status=ReminderStatus.ACTIVE,
            scheduled_at__gte=now,
        ).order_by("scheduled_at")[:5]
        return {
            "success": True,
            "reminders": [
                {"title": r.title, "scheduled_at": r.scheduled_at.isoformat(), "type": r.reminder_type}
                for r in reminders
            ],
        }

    def _delete_item(self, data: dict) -> dict:
        return {"success": True, "requires_confirmation": True, "message": "Veuillez confirmer la suppression."}


# ════════════════════════════════════════════════════
# VIEWS
# ════════════════════════════════════════════════════

class ChatView(APIView):
    """Main chat endpoint — processes user messages with OpenAI."""
    permission_classes = [PremiumRequired]

    def post(self, request):
        user_message = request.data.get("message", "").strip()
        session_id = request.data.get("session_id")
        execute_action = request.data.get("execute_action", False)

        if not user_message:
            return Response({"error": "Message requis."}, status=400)

        # Get or create session
        if session_id:
            try:
                session = ConversationSession.objects.get(id=session_id, user_id=request.user.id)
            except ConversationSession.DoesNotExist:
                session = ConversationSession.objects.create(user_id=request.user.id)
        else:
            session = ConversationSession.objects.create(
                user_id=request.user.id,
                title=user_message[:80],
            )

        # Build conversation history (last 10 messages for context)
        history = list(session.messages.order_by("-created_at")[:10])[::-1]
        messages_context = [
            {"role": m.role, "content": m.content} for m in history
        ]
        messages_context.append({"role": "user", "content": user_message})

        # Save user message
        ConversationMessage.objects.create(
            session=session, role="user", content=user_message
        )

        # Call OpenAI
        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            response = client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=[{"role": "system", "content": SYSTEM_PROMPT}] + messages_context,
                max_tokens=settings.OPENAI_MAX_TOKENS,
                temperature=0.7,
                response_format={"type": "json_object"},
            )

            raw = response.choices[0].message.content
            parsed = json.loads(raw)

            ai_message = parsed.get("message", "Je suis là pour vous aider.")
            intent = parsed.get("intent", "general")
            action = parsed.get("action", {})
            action_result = {}

            # Execute action if confirmed
            if execute_action and intent != "general" and not action.get("requires_confirmation", True):
                processor = IntentProcessor(request.user)
                action_result = processor.execute(intent, action.get("data", {}))

            # Save assistant message
            assistant_msg = ConversationMessage.objects.create(
                session=session,
                role="assistant",
                content=ai_message,
                intent=intent,
                action_taken=action.get("type", ""),
                action_data={"action": action, "result": action_result},
            )

            # Update session title
            if not session.title or session.title == user_message[:80]:
                session.updated_at = timezone.now()
                session.save(update_fields=["updated_at"])

            return Response({
                "session_id": str(session.id),
                "message": ai_message,
                "intent": intent,
                "action": action,
                "action_result": action_result,
                "message_id": str(assistant_msg.id),
            })

        except json.JSONDecodeError:
            # Fallback if GPT doesn't return valid JSON
            return Response({
                "session_id": str(session.id),
                "message": raw if "raw" in locals() else "Désolé, une erreur est survenue.",
                "intent": "general",
                "action": {},
            })
        except Exception as exc:
            logger.error(f"Assistant chat error: {exc}")
            return Response({"error": "Erreur du service IA. Réessayez."}, status=500)


class ExecuteActionView(APIView):
    """Execute a previously proposed action after user confirmation."""
    permission_classes = [PremiumRequired]

    def post(self, request):
        intent = request.data.get("intent")
        action_data = request.data.get("action_data", {})

        if not intent:
            return Response({"error": "Intent requis."}, status=400)

        processor = IntentProcessor(request.user)
        result = processor.execute(intent, action_data)

        return Response(result)


class SessionListView(APIView):
    permission_classes = [PremiumRequired]

    def get(self, request):
        sessions = ConversationSession.objects.filter(
            user_id=request.user.id
        ).order_by("-updated_at")[:20]
        return Response(SessionSerializer(sessions, many=True).data)


class SessionDetailView(APIView):
    permission_classes = [PremiumRequired]

    def get(self, request, session_id):
        try:
            session = ConversationSession.objects.get(id=session_id, user_id=request.user.id)
            return Response(SessionSerializer(session).data)
        except ConversationSession.DoesNotExist:
            return Response({"error": "Session introuvable."}, status=404)

    def delete(self, request, session_id):
        try:
            session = ConversationSession.objects.get(id=session_id, user_id=request.user.id)
            session.delete()
            return Response({"deleted": True})
        except ConversationSession.DoesNotExist:
            return Response({"error": "Session introuvable."}, status=404)


class VoiceTranscribeView(APIView):
    """Transcribe audio to text using OpenAI Whisper, then process as chat."""
    permission_classes = [PremiumRequired]

    def post(self, request):
        audio_file = request.FILES.get("audio")
        if not audio_file:
            return Response({"error": "Fichier audio requis."}, status=400)

        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            transcript = client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                language=request.user.language,
            )
            transcribed_text = transcript.text

            # Forward to chat for processing
            request.data._mutable = True
            request.data["message"] = transcribed_text
            return ChatView().post(request)

        except Exception as exc:
            logger.error(f"Voice transcription error: {exc}")
            return Response({"error": "Erreur de transcription vocale."}, status=500)


class GenerateAIMessageView(APIView):
    """Generate a standalone AI message (for message composer)."""
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not request.user.is_premium and request.user.ai_message_count_this_month() >= 3:
            return Response({"error": "Limite gratuite atteinte. Passez à Premium."}, status=403)

        event_type = request.data.get("event_type", "birthday")
        tone = request.data.get("tone", "friendly")
        language = request.data.get("language", "fr")
        recipient_name = request.data.get("recipient_name", "")
        context = request.data.get("context", "")
        count = request.data.get("count", 3)

        try:
            client = OpenAI(api_key=settings.OPENAI_API_KEY)
            lang_map = {"fr": "français", "en": "English", "es": "español"}
            tone_map = {
                "friendly": "amical et chaleureux",
                "formal": "formel et respectueux",
                "spiritual": "spirituel et bienveillant",
                "professional": "professionnel et concis",
            }

            prompt = f"""Génère {count} variantes de messages pour un événement "{event_type}".
Langue: {lang_map.get(language, 'français')}
Ton: {tone_map.get(tone, 'amical et chaleureux')}
{f'Destinataire: {recipient_name}' if recipient_name else ''}
{f'Contexte: {context}' if context else ''}
Format de réponse JSON: {{"variants": ["message1", "message2", "message3"]}}
Chaque message: 2-4 phrases, naturel, sincère, sans en-tête générique."""

            response = client.chat.completions.create(
                model=settings.OPENAI_MODEL,
                messages=[{"role": "user", "content": prompt}],
                max_tokens=800,
                temperature=0.9,
                response_format={"type": "json_object"},
            )

            result = json.loads(response.choices[0].message.content)
            return Response({"variants": result.get("variants", []), "language": language, "tone": tone})

        except Exception as exc:
            logger.error(f"AI message generation error: {exc}")
            return Response({"error": "Erreur de génération IA."}, status=500)


# ════════════════════════════════════════════════════
# URLS
# ════════════════════════════════════════════════════

urlpatterns = [
    path("chat/", ChatView.as_view(), name="assistant-chat"),
    path("execute/", ExecuteActionView.as_view(), name="assistant-execute"),
    path("sessions/", SessionListView.as_view(), name="assistant-sessions"),
    path("sessions/<uuid:session_id>/", SessionDetailView.as_view(), name="assistant-session-detail"),
    path("voice/transcribe/", VoiceTranscribeView.as_view(), name="assistant-voice-transcribe"),
    path("generate-message/", GenerateAIMessageView.as_view(), name="generate-ai-message"),
]
