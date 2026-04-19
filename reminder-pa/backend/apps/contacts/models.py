"""
Reminder.PA — Contacts Models
Contact, Connection, Circle, Group, MailingList
"""
import uuid
from django.db import models
from apps.accounts.models import User


class ContactType(models.TextChoices):
    PERSONAL = "personal", "Personnel"
    PROFESSIONAL = "professional", "Professionnel"
    BUSINESS = "business", "Business"


class CircleType(models.TextChoices):
    PRIVATE = "private", "Privé"
    INNER = "inner", "Intime"
    OUTER = "outer", "Externe"


class ConnectionType(models.TextChoices):
    FAMILY = "family", "Famille"
    FRIEND = "friend", "Ami"
    COLLEAGUE = "colleague", "Collègue"
    SPOUSE = "spouse", "Époux/se"
    CLASSMATE = "classmate", "Camarade"


class GroupType(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="group_types")
    name = models.CharField(max_length=100)  # e.g. "Happy Hour", "Prayer Group", "Gym"
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "group_types"
        unique_together = [["owner", "name"]]


class Contact(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="contacts")
    first_name = models.CharField(max_length=100)
    last_name = models.CharField(max_length=100, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=30, blank=True)
    contact_type = models.CharField(
        max_length=20, choices=ContactType.choices, default=ContactType.PERSONAL
    )
    language = models.CharField(max_length=5, default="fr")
    notes = models.TextField(blank=True)
    birthday = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "contacts"
        indexes = [models.Index(fields=["owner"], name="idx_contacts_owner_user_id")]

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    def __str__(self):
        return self.full_name


class Connection(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="connections")
    contact = models.ForeignKey(Contact, on_delete=models.CASCADE, related_name="connections")
    circle = models.CharField(
        max_length=20, choices=CircleType.choices, default=CircleType.OUTER
    )
    connection_types = models.JSONField(default=list)  # ["family","friend"]
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "connections"
        unique_together = [["owner", "contact"]]


class MailingList(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="mailing_lists")
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    contacts = models.ManyToManyField(Contact, through="MailingListContact", blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "mailing_lists"

    def __str__(self):
        return self.name


class MailingListContact(models.Model):
    mailing_list = models.ForeignKey(MailingList, on_delete=models.CASCADE)
    contact = models.ForeignKey(Contact, on_delete=models.CASCADE)
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "mailing_list_contacts"
        unique_together = [["mailing_list", "contact"]]


class Group(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name="contact_groups")
    name = models.CharField(max_length=200)
    group_type = models.ForeignKey(
        GroupType, on_delete=models.SET_NULL, null=True, blank=True
    )
    connections = models.ManyToManyField(Connection, blank=True, related_name="groups")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "groups"

    def __str__(self):
        return self.name
