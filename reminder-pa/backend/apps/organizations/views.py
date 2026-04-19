"""Reminder.PA — Organizations (all-in-one)"""
import uuid
from django.db import models
from django.urls import path
from rest_framework import generics, permissions, serializers
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.accounts.models import User


# ════════════════════════════════════════════════════
# MODELS
# ════════════════════════════════════════════════════

class OrgType(models.TextChoices):
    CHURCH = "church", "Église"
    SCHOOL = "school", "École"
    ASSOCIATION = "association", "Association"
    SME = "sme", "PME"
    ADMINISTRATION = "administration", "Administration"
    OTHER = "other", "Autre"


class Organization(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    org_type = models.CharField(max_length=30, choices=OrgType.choices, default=OrgType.OTHER)
    description = models.TextField(blank=True)
    logo_url = models.URLField(blank=True)
    admin = models.ForeignKey(
        User, on_delete=models.PROTECT, related_name="administered_orgs"
    )
    is_premium = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "organizations"

    def __str__(self):
        return self.name


class OrgMemberRole(models.TextChoices):
    ADMIN = "admin", "Administrateur"
    MODERATOR = "moderator", "Modérateur"
    MEMBER = "member", "Membre"


class OrganizationMember(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="members")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="org_memberships", null=True, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    name = models.CharField(max_length=200, blank=True)
    role = models.CharField(max_length=20, choices=OrgMemberRole.choices, default=OrgMemberRole.MEMBER)
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "organization_members"

    def get_email(self):
        return self.user.email if self.user else self.email

    def get_phone(self):
        return self.user.phone if self.user else self.phone


# ════════════════════════════════════════════════════
# SERIALIZERS
# ════════════════════════════════════════════════════

class OrgMemberSerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationMember
        fields = ["id", "user", "user_name", "email", "phone", "name", "role", "joined_at"]

    def get_user_name(self, obj):
        return obj.user.full_name if obj.user else obj.name


class OrganizationSerializer(serializers.ModelSerializer):
    member_count = serializers.SerializerMethodField()
    admin_name = serializers.CharField(source="admin.full_name", read_only=True)
    user_role = serializers.SerializerMethodField()

    class Meta:
        model = Organization
        fields = [
            "id", "name", "org_type", "description", "logo_url",
            "admin", "admin_name", "is_premium",
            "member_count", "user_role", "created_at",
        ]
        read_only_fields = ["id", "admin", "created_at"]

    def get_member_count(self, obj):
        return obj.members.count()

    def get_user_role(self, obj):
        user = self.context["request"].user
        member = obj.members.filter(user=user).first()
        if obj.admin == user:
            return "admin"
        return member.role if member else None


# ════════════════════════════════════════════════════
# VIEWS
# ════════════════════════════════════════════════════

class PremiumRequired(permissions.BasePermission):
    message = "Cette fonctionnalité est réservée aux utilisateurs Premium."
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_premium


class OrganizationListCreateView(generics.ListCreateAPIView):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return Organization.objects.filter(
            models.Q(admin=self.request.user) | models.Q(members__user=self.request.user)
        ).distinct()

    def perform_create(self, serializer):
        org = serializer.save(admin=self.request.user)
        # Auto-add creator as admin member
        OrganizationMember.objects.create(
            organization=org, user=self.request.user, role=OrgMemberRole.ADMIN
        )


class OrganizationDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = OrganizationSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return Organization.objects.filter(
            models.Q(admin=self.request.user) | models.Q(members__user=self.request.user)
        ).distinct()


class OrgMemberListView(generics.ListCreateAPIView):
    serializer_class = OrgMemberSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return OrganizationMember.objects.filter(organization_id=self.kwargs["org_id"])

    def perform_create(self, serializer):
        serializer.save(organization_id=self.kwargs["org_id"])


class OrgBroadcastView(APIView):
    """Send a reminder to all members of an organization."""
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def post(self, request, org_id):
        try:
            org = Organization.objects.get(id=org_id, admin=request.user)
        except Organization.DoesNotExist:
            return Response({"error": "Organisation introuvable ou accès refusé."}, status=404)

        from apps.reminders.models import Reminder, ReminderRecipient, ReminderType, ReminderStatus
        from dateutil.parser import parse as parse_date

        reminder = Reminder.objects.create(
            owner=request.user,
            title=request.data.get("title", f"Annonce — {org.name}"),
            description=request.data.get("message", ""),
            reminder_type=ReminderType.OTHER,
            scheduled_at=parse_date(request.data["scheduled_at"]),
            channels=request.data.get("channels", ["email", "sms"]),
            status=ReminderStatus.ACTIVE,
        )

        members = org.members.all()
        for member in members:
            ReminderRecipient.objects.create(
                reminder=reminder,
                user=member.user,
                email=member.get_email(),
                phone=member.get_phone(),
                name=member.name or (member.user.full_name if member.user else ""),
            )

        return Response({
            "reminder_id": str(reminder.id),
            "recipients_count": members.count(),
            "message": f"Rappel planifié pour {members.count()} membre(s).",
        })


# ════════════════════════════════════════════════════
# URLS
# ════════════════════════════════════════════════════

urlpatterns = [
    path("", OrganizationListCreateView.as_view(), name="org-list"),
    path("<uuid:pk>/", OrganizationDetailView.as_view(), name="org-detail"),
    path("<uuid:org_id>/members/", OrgMemberListView.as_view(), name="org-members"),
    path("<uuid:org_id>/broadcast/", OrgBroadcastView.as_view(), name="org-broadcast"),
]
