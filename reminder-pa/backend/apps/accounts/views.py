"""Reminder.PA — Accounts Views"""
from rest_framework import generics, status, permissions
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.tokens import RefreshToken
from django.utils import timezone
from django.contrib.auth import update_session_auth_hash
import secrets

from .models import User, EmailVerificationToken, AuditLog
from .serializers import (
    UserRegistrationSerializer,
    UserSerializer,
    UserUpdateSerializer,
    ChangePasswordSerializer,
    CustomTokenObtainPairSerializer,
)
from .tasks import send_verification_email


class RegisterView(generics.CreateAPIView):
    serializer_class = UserRegistrationSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Send verification email async
        token = secrets.token_urlsafe(32)
        expiry = timezone.now() + timezone.timedelta(hours=24)
        EmailVerificationToken.objects.create(user=user, token=token, expires_at=expiry)
        send_verification_email.delay(str(user.id), token)

        # Issue JWT tokens
        refresh = RefreshToken.for_user(user)
        AuditLog.objects.create(user=user, action="user_registered", resource_type="user", resource_id=str(user.id))

        return Response({
            "user": UserSerializer(user).data,
            "tokens": {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            "message": "Compte créé. Vérifiez votre email.",
        }, status=status.HTTP_201_CREATED)


class LoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer
    permission_classes = [permissions.AllowAny]

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == 200:
            user = User.objects.get(email=request.data.get("email"))
            AuditLog.objects.create(
                user=user, action="user_login",
                ip_address=request.META.get("REMOTE_ADDR"),
            )
        return response


class LogoutView(generics.GenericAPIView):
    def post(self, request):
        try:
            token = RefreshToken(request.data["refresh"])
            token.blacklist()
            AuditLog.objects.create(user=request.user, action="user_logout")
            return Response({"message": "Déconnecté avec succès."})
        except Exception:
            return Response({"error": "Token invalide."}, status=400)


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user

    def get_serializer_class(self):
        if self.request.method in ["PUT", "PATCH"]:
            return UserUpdateSerializer
        return UserSerializer


class ChangePasswordView(generics.GenericAPIView):
    serializer_class = ChangePasswordSerializer

    def post(self, request):
        serializer = self.get_serializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save()
        AuditLog.objects.create(user=request.user, action="password_changed")
        return Response({"message": "Mot de passe modifié avec succès."})


@api_view(["POST"])
@permission_classes([permissions.AllowAny])
def verify_email(request, token):
    try:
        vt = EmailVerificationToken.objects.get(
            token=token, used=False, expires_at__gt=timezone.now()
        )
        vt.user.email_verified = True
        vt.user.save(update_fields=["email_verified"])
        vt.used = True
        vt.save(update_fields=["used"])
        return Response({"message": "Email vérifié avec succès."})
    except EmailVerificationToken.DoesNotExist:
        return Response({"error": "Token invalide ou expiré."}, status=400)


@api_view(["GET"])
def dashboard_stats(request):
    """Quick stats for the dashboard."""
    from apps.reminders.models import Reminder
    from apps.messages.models import MessageDelivery

    user = request.user
    now = timezone.now()

    stats = {
        "upcoming_reminders": Reminder.objects.filter(
            owner=user, scheduled_at__gte=now, status="active"
        ).count(),
        "sent_this_month": MessageDelivery.objects.filter(
            reminder__owner=user,
            sent_at__month=now.month,
            sent_at__year=now.year,
            status="sent",
        ).count(),
        "contacts_count": user.contacts.count(),
        "active_automations": (
            user.bills.filter(is_active=True).count()
            + user.orders.filter(status="pending").count()
        ),
    }
    return Response(stats)
