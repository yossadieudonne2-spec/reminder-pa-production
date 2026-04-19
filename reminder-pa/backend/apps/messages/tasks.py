"""
Reminder.PA — Message Delivery Celery Tasks
SendGrid, Twilio SMS, Twilio Voice, WhatsApp, OpenAI
"""
import logging
from celery import shared_task
from django.conf import settings
from django.utils import timezone

logger = logging.getLogger(__name__)


def get_reminder_and_message(reminder_id):
    from apps.reminders.models import Reminder
    from .models import Message
    reminder = Reminder.objects.select_related("owner").get(id=reminder_id)
    return reminder


@shared_task(bind=True, max_retries=3, default_retry_delay=300)
def send_email_notification(self, reminder_id, recipient_email, recipient_name):
    """Send reminder via SendGrid."""
    from .models import Message, MessageDelivery, DeliveryStatus, MessageChannel
    import sendgrid
    from sendgrid.helpers.mail import Mail

    try:
        reminder = get_reminder_and_message(reminder_id)
        message_content = reminder.ai_message or reminder.title

        # Create delivery record
        delivery = MessageDelivery.objects.create(
            reminder=reminder,
            channel=MessageChannel.EMAIL,
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            status=DeliveryStatus.PENDING,
        )

        sg = sendgrid.SendGridAPIClient(api_key=settings.SENDGRID_API_KEY)
        mail = Mail(
            from_email=(settings.DEFAULT_FROM_EMAIL, "Reminder.PA"),
            to_emails=recipient_email,
            subject=f"⏰ Reminder.PA — {reminder.title}",
            html_content=f"""
            <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
              <div style="background:#0a0f2e;padding:24px;border-radius:12px 12px 0 0">
                <h1 style="color:#67e8f9;margin:0">⏰ Reminder.PA</h1>
              </div>
              <div style="background:#f8fafc;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e2e8f0">
                <h2 style="color:#0a0f2e">{reminder.title}</h2>
                <p style="color:#475569;font-size:16px;line-height:1.6">{message_content}</p>
                {f'<p style="color:#94a3b8;font-size:14px">{reminder.description}</p>' if reminder.description else ''}
                <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0">
                <p style="color:#94a3b8;font-size:12px">
                  Rappel programmé le {reminder.scheduled_at.strftime('%d/%m/%Y à %H:%M')}<br>
                  <a href="https://reminder-pa.com/reminders/{reminder.id}" style="color:#06b6d4">Gérer ce rappel</a>
                </p>
              </div>
            </div>
            """,
        )

        response = sg.send(mail)
        delivery.status = DeliveryStatus.SENT
        delivery.sent_at = timezone.now()
        delivery.provider_message_id = response.headers.get("X-Message-Id", "")
        delivery.save()
        logger.info(f"Email sent to {recipient_email} for reminder {reminder_id}")

    except Exception as exc:
        logger.error(f"Email failed for {reminder_id}: {exc}")
        if delivery:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = str(exc)
            delivery.save()
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=120)
def send_sms_notification(self, reminder_id, recipient_phone, recipient_name):
    """Send reminder via Twilio SMS."""
    from .models import MessageDelivery, DeliveryStatus, MessageChannel
    from twilio.rest import Client as TwilioClient

    delivery = None
    try:
        reminder = get_reminder_and_message(reminder_id)
        if not reminder.owner.is_premium:
            logger.warning(f"SMS blocked for non-premium user {reminder.owner.id}")
            return

        message_content = reminder.ai_message or f"Reminder.PA: {reminder.title}"
        sms_body = f"{message_content}\n\n— Reminder.PA"[:160]

        delivery = MessageDelivery.objects.create(
            reminder=reminder,
            channel=MessageChannel.SMS,
            recipient_phone=recipient_phone,
            recipient_name=recipient_name,
            status=DeliveryStatus.PENDING,
        )

        client = TwilioClient(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        msg = client.messages.create(
            body=sms_body,
            from_=settings.TWILIO_PHONE_NUMBER,
            to=recipient_phone,
        )

        delivery.status = DeliveryStatus.SENT
        delivery.sent_at = timezone.now()
        delivery.provider_message_id = msg.sid
        delivery.save()
        logger.info(f"SMS sent to {recipient_phone} SID={msg.sid}")

    except Exception as exc:
        logger.error(f"SMS failed for {reminder_id}: {exc}")
        if delivery:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = str(exc)
            delivery.save()
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=2, default_retry_delay=300)
def send_voice_call(self, reminder_id, recipient_phone):
    """Initiate automated voice call via Twilio."""
    from .models import MessageDelivery, DeliveryStatus, MessageChannel
    from twilio.rest import Client as TwilioClient

    delivery = None
    try:
        reminder = get_reminder_and_message(reminder_id)
        if not reminder.owner.is_premium:
            return

        delivery = MessageDelivery.objects.create(
            reminder=reminder,
            channel=MessageChannel.CALL,
            recipient_phone=recipient_phone,
            status=DeliveryStatus.PENDING,
        )

        message_text = reminder.ai_message or f"Bonjour, ceci est un rappel de Reminder.PA concernant {reminder.title}."
        twiml = f"""<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="fr-FR" voice="Polly.Lea">{message_text}</Say>
  <Pause length="1"/>
  <Say language="fr-FR" voice="Polly.Lea">Ce rappel vous a été envoyé par Reminder PA. Bonne journée !</Say>
</Response>"""

        client = TwilioClient(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        call = client.calls.create(
            twiml=twiml,
            to=recipient_phone,
            from_=settings.TWILIO_PHONE_NUMBER,
        )

        delivery.status = DeliveryStatus.SENT
        delivery.sent_at = timezone.now()
        delivery.provider_message_id = call.sid
        delivery.save()
        logger.info(f"Voice call initiated to {recipient_phone} SID={call.sid}")

    except Exception as exc:
        logger.error(f"Voice call failed for {reminder_id}: {exc}")
        if delivery:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = str(exc)
            delivery.save()
        raise self.retry(exc=exc)


@shared_task(bind=True, max_retries=3, default_retry_delay=120)
def send_whatsapp_notification(self, reminder_id, recipient_phone):
    """Send WhatsApp message via Twilio."""
    from .models import MessageDelivery, DeliveryStatus, MessageChannel
    from twilio.rest import Client as TwilioClient

    delivery = None
    try:
        reminder = get_reminder_and_message(reminder_id)
        if not reminder.owner.is_premium:
            return

        delivery = MessageDelivery.objects.create(
            reminder=reminder,
            channel=MessageChannel.WHATSAPP,
            recipient_phone=recipient_phone,
            status=DeliveryStatus.PENDING,
        )

        client = TwilioClient(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
        msg = client.messages.create(
            body=f"⏰ *Reminder.PA*\n\n{reminder.ai_message or reminder.title}",
            from_=f"whatsapp:{settings.TWILIO_PHONE_NUMBER}",
            to=f"whatsapp:{recipient_phone}",
        )

        delivery.status = DeliveryStatus.SENT
        delivery.sent_at = timezone.now()
        delivery.provider_message_id = msg.sid
        delivery.save()

    except Exception as exc:
        logger.error(f"WhatsApp failed for {reminder_id}: {exc}")
        if delivery:
            delivery.status = DeliveryStatus.FAILED
            delivery.error_message = str(exc)
            delivery.save()
        raise self.retry(exc=exc)


@shared_task
def retry_failed_deliveries():
    """Retry deliveries that failed in last 2 hours (max 3 retries)."""
    from .models import MessageDelivery, DeliveryStatus
    from apps.reminders.models import Reminder

    cutoff = timezone.now() - timezone.timedelta(hours=2)
    failed = MessageDelivery.objects.filter(
        status=DeliveryStatus.FAILED,
        retry_count__lt=3,
        created_at__gte=cutoff,
    )

    for delivery in failed:
        delivery.retry_count += 1
        delivery.status = DeliveryStatus.RETRYING
        delivery.save(update_fields=["retry_count", "status"])

        if delivery.channel == "email":
            send_email_notification.delay(
                str(delivery.reminder_id),
                delivery.recipient_email,
                delivery.recipient_name,
            )
        elif delivery.channel == "sms":
            send_sms_notification.delay(
                str(delivery.reminder_id), delivery.recipient_phone, delivery.recipient_name
            )

    logger.info(f"Retrying {failed.count()} failed deliveries")


@shared_task
def generate_ai_message(reminder_id: str, event_type: str, tone: str, language: str, recipient_name: str = ""):
    """Generate a personalized message using OpenAI and attach to reminder."""
    from apps.reminders.models import Reminder
    from openai import OpenAI

    try:
        reminder = Reminder.objects.get(id=reminder_id)
        client = OpenAI(api_key=settings.OPENAI_API_KEY)

        lang_map = {"fr": "français", "en": "English", "es": "español"}
        tone_map = {
            "friendly": "amical et chaleureux",
            "formal": "formel et respectueux",
            "spiritual": "spirituel et bienveillant",
            "professional": "professionnel et concis",
        }

        prompt = f"""Tu es un assistant personnel expert en rédaction de messages.
Génère un message personnalisé pour un rappel de type "{event_type}".
Langue: {lang_map.get(language, 'français')}
Ton: {tone_map.get(tone, 'amical et chaleureux')}
{f'Destinataire: {recipient_name}' if recipient_name else ''}
Longueur: 2-4 phrases maximum, naturel et sincère.
Ne mets pas de salutation générique. Sois créatif et personnalisé."""

        response = client.chat.completions.create(
            model=settings.OPENAI_MODEL,
            messages=[{"role": "user", "content": prompt}],
            max_tokens=settings.OPENAI_MAX_TOKENS,
            temperature=0.8,
        )

        message = response.choices[0].message.content.strip()
        reminder.ai_message = message
        reminder.ai_tone = tone
        reminder.ai_language = language
        reminder.save(update_fields=["ai_message", "ai_tone", "ai_language"])
        logger.info(f"AI message generated for reminder {reminder_id}")
        return message

    except Exception as exc:
        logger.error(f"AI message generation failed: {exc}")
        return None
