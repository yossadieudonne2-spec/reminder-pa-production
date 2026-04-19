"""Reminder.PA — Contacts Views, Serializers & URLs"""
from rest_framework import generics, permissions, serializers, filters
from django_filters.rest_framework import DjangoFilterBackend
from django.urls import path
from .models import Contact, Connection, MailingList, Group, GroupType


# ════════════════════════════════════════════════════
# SERIALIZERS
# ════════════════════════════════════════════════════

class ContactSerializer(serializers.ModelSerializer):
    full_name = serializers.ReadOnlyField()

    class Meta:
        model = Contact
        fields = [
            "id", "first_name", "last_name", "full_name",
            "email", "phone", "contact_type", "language",
            "notes", "birthday", "created_at",
        ]
        read_only_fields = ["id", "full_name", "created_at"]


class ConnectionSerializer(serializers.ModelSerializer):
    contact = ContactSerializer(read_only=True)

    class Meta:
        model = Connection
        fields = ["id", "contact", "circle", "connection_types", "created_at"]


class MailingListSerializer(serializers.ModelSerializer):
    contact_count = serializers.SerializerMethodField()

    class Meta:
        model = MailingList
        fields = ["id", "name", "description", "contact_count", "created_at"]

    def get_contact_count(self, obj):
        return obj.contacts.count()


class GroupSerializer(serializers.ModelSerializer):
    member_count = serializers.SerializerMethodField()
    group_type_name = serializers.CharField(source="group_type.name", read_only=True)

    class Meta:
        model = Group
        fields = ["id", "name", "group_type", "group_type_name", "member_count", "created_at"]

    def get_member_count(self, obj):
        return obj.connections.count()


# ════════════════════════════════════════════════════
# VIEWS
# ════════════════════════════════════════════════════

class ContactListCreateView(generics.ListCreateAPIView):
    serializer_class = ContactSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["contact_type"]
    search_fields = ["first_name", "last_name", "email", "phone"]

    def get_queryset(self):
        return self.request.user.contacts.all()

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class ContactDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = ContactSerializer

    def get_queryset(self):
        return self.request.user.contacts.all()


class ConnectionListView(generics.ListCreateAPIView):
    serializer_class = ConnectionSerializer

    def get_queryset(self):
        return self.request.user.connections.select_related("contact")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class MailingListView(generics.ListCreateAPIView):
    serializer_class = MailingListSerializer

    def get_queryset(self):
        return self.request.user.mailing_lists.all()

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class MailingListDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MailingListSerializer

    def get_queryset(self):
        return self.request.user.mailing_lists.all()


class GroupListView(generics.ListCreateAPIView):
    serializer_class = GroupSerializer

    def get_queryset(self):
        return self.request.user.groups.select_related("group_type")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


# ════════════════════════════════════════════════════
# URLS
# ════════════════════════════════════════════════════

urlpatterns = [
    path("", ContactListCreateView.as_view(), name="contact-list"),
    path("<uuid:pk>/", ContactDetailView.as_view(), name="contact-detail"),
    path("connections/", ConnectionListView.as_view(), name="connection-list"),
    path("mailing-lists/", MailingListView.as_view(), name="mailing-list"),
    path("mailing-lists/<uuid:pk>/", MailingListDetailView.as_view(), name="mailing-list-detail"),
    path("groups/", GroupListView.as_view(), name="group-list"),
]
