"""Reminder.PA — Accounts Celery Tasks"""
from celery import shared_task
import logging

logger = logging.getLogger(__name__)


@shared_task
def send_verification_email(user_id: str, token: str):
    """Send email verification link to new user."""
    from apps.accounts.models import User
    import sendgrid
    from sendgrid.helpers.mail import Mail
    from django.conf import settings

    try:
        user = User.objects.get(id=user_id)
        verify_url = f"{settings.FRONTEND_URL}/verify-email/{token}"

        sg = sendgrid.SendGridAPIClient(api_key=settings.SENDGRID_API_KEY)
        mail = Mail(
            from_email=(settings.DEFAULT_FROM_EMAIL, "Reminder.PA"),
            to_emails=user.email,
            subject="✅ Vérifiez votre adresse email — Reminder.PA",
            html_content=f"""
            <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
              <div style="background:#0a0f2e;padding:24px;border-radius:12px 12px 0 0">
                <h1 style="color:#67e8f9;margin:0">⏰ Reminder.PA</h1>
              </div>
              <div style="background:#f8fafc;padding:24px;border-radius:0 0 12px 12px;border:1px solid #e2e8f0">
                <h2 style="color:#0a0f2e">Bienvenue, {user.first_name} !</h2>
                <p style="color:#475569">Merci de vous être inscrit sur Reminder.PA.</p>
                <p style="color:#475569">Cliquez sur le bouton ci-dessous pour vérifier votre adresse email :</p>
                <div style="text-align:center;margin:24px 0">
                  <a href="{verify_url}"
                     style="background:linear-gradient(135deg,#2563eb,#06b6d4);color:white;padding:12px 28px;
                            border-radius:8px;text-decoration:none;font-weight:bold;display:inline-block">
                    ✅ Vérifier mon email
                  </a>
                </div>
                <p style="color:#94a3b8;font-size:12px">
                  Ce lien expire dans 24 heures.<br>
                  Si vous n'avez pas créé de compte, ignorez cet email.
                </p>
              </div>
            </div>
            """,
        )
        if settings.SENDGRID_API_KEY:
            sg.send(mail)
        logger.info(f"Verification email sent to {user.email}")

    except Exception as exc:
        logger.error(f"Verification email failed for user {user_id}: {exc}")


@shared_task
def cleanup_expired_tokens():
    """Daily cleanup of expired email verification tokens."""
    from apps.accounts.models import EmailVerificationToken
    from django.utils import timezone

    deleted, _ = EmailVerificationToken.objects.filter(
        expires_at__lt=timezone.now()
    ).delete()
    logger.info(f"Cleaned up {deleted} expired tokens")
