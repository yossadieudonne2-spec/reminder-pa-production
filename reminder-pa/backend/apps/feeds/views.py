"""Reminder.PA — Feeds Models, Views, Tasks"""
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

class FeedType(models.TextChoices):
    CAR_FOR_SALE = "car_for_sale", "Voiture à vendre"
    HOUSE_FOR_SALE = "house_for_sale", "Maison à vendre"
    APARTMENT_RENTAL = "apartment_rental", "Appartement à louer"
    GARAGE_SALE = "garage_sale", "Vente de garage"
    JOB_POSTING = "job_posting", "Offre d'emploi"
    COLOCATION = "colocation", "Colocation"
    LOCAL_OPPORTUNITY = "local_opportunity", "Opportunité locale"


class Feed(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    feed_type = models.CharField(max_length=30, choices=FeedType.choices, unique=True)
    name = models.CharField(max_length=100)
    description = models.CharField(max_length=255, blank=True)
    icon = models.CharField(max_length=10, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "feeds"


class UserFeedSubscription(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="feed_subscriptions")
    feed = models.ForeignKey(Feed, on_delete=models.CASCADE, related_name="subscriptions")
    filters = models.JSONField(default=dict, help_text="e.g. {location, max_price, keywords}")
    is_active = models.BooleanField(default=True)
    notification_channels = models.JSONField(default=list)  # ["email","sms"]
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "user_feed_subscriptions"
        unique_together = [["user", "feed"]]


class FeedItem(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    feed = models.ForeignKey(Feed, on_delete=models.CASCADE, related_name="items")
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)
    currency = models.CharField(max_length=3, default="EUR")
    location = models.CharField(max_length=200, blank=True)
    source_url = models.URLField(blank=True)
    image_url = models.URLField(blank=True)
    metadata = models.JSONField(default=dict)
    published_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "feed_items"
        ordering = ["-published_at"]
        indexes = [models.Index(fields=["feed", "-published_at"])]


# ════════════════════════════════════════════════════
# SERIALIZERS
# ════════════════════════════════════════════════════

class FeedSerializer(serializers.ModelSerializer):
    subscriber_count = serializers.SerializerMethodField()
    is_subscribed = serializers.SerializerMethodField()

    class Meta:
        model = Feed
        fields = ["id", "feed_type", "name", "description", "icon", "subscriber_count", "is_subscribed"]

    def get_subscriber_count(self, obj):
        return obj.subscriptions.filter(is_active=True).count()

    def get_is_subscribed(self, obj):
        user = self.context["request"].user
        return obj.subscriptions.filter(user=user, is_active=True).exists()


class FeedSubscriptionSerializer(serializers.ModelSerializer):
    feed = FeedSerializer(read_only=True)
    feed_id = serializers.UUIDField(write_only=True)

    class Meta:
        model = UserFeedSubscription
        fields = ["id", "feed", "feed_id", "filters", "is_active", "notification_channels", "created_at"]
        read_only_fields = ["id", "created_at"]


class FeedItemSerializer(serializers.ModelSerializer):
    feed_type = serializers.CharField(source="feed.feed_type", read_only=True)

    class Meta:
        model = FeedItem
        fields = ["id", "feed_type", "title", "description", "price", "currency", "location", "source_url", "image_url", "published_at"]


# ════════════════════════════════════════════════════
# VIEWS
# ════════════════════════════════════════════════════

class FeedListView(generics.ListAPIView):
    serializer_class = FeedSerializer
    queryset = Feed.objects.filter(is_active=True)


class FeedSubscriptionListView(generics.ListAPIView):
    serializer_class = FeedSubscriptionSerializer

    def get_queryset(self):
        return self.request.user.feed_subscriptions.select_related("feed")


class ToggleFeedSubscriptionView(APIView):
    def post(self, request, feed_type):
        try:
            feed = Feed.objects.get(feed_type=feed_type)
        except Feed.DoesNotExist:
            return Response({"error": "Feed introuvable."}, status=404)

        sub, created = UserFeedSubscription.objects.get_or_create(
            user=request.user, feed=feed,
            defaults={"filters": request.data.get("filters", {}), "notification_channels": ["email"]},
        )
        if not created:
            sub.is_active = not sub.is_active
            sub.save(update_fields=["is_active"])

        return Response({"subscribed": sub.is_active, "feed_type": feed_type})


class FeedItemsView(generics.ListAPIView):
    serializer_class = FeedItemSerializer

    def get_queryset(self):
        # Return items from feeds user is subscribed to
        user_feeds = self.request.user.feed_subscriptions.filter(
            is_active=True
        ).values_list("feed_id", flat=True)
        return FeedItem.objects.filter(feed_id__in=user_feeds).order_by("-published_at")[:50]


# ════════════════════════════════════════════════════
# TASKS
# ════════════════════════════════════════════════════

from celery import shared_task
import logging
logger = logging.getLogger(__name__)


@shared_task
def refresh_all_feeds():
    """Refresh all active feeds every 30 minutes."""
    feeds = Feed.objects.filter(is_active=True)
    for feed in feeds:
        refresh_feed.delay(str(feed.id))
    logger.info(f"Scheduled refresh for {feeds.count()} feeds")


@shared_task
def refresh_feed(feed_id: str):
    """Fetch new items for a feed from external APIs."""
    # Production: integrate with real APIs
    # (LeBonCoin, SeLoger, Indeed, etc.)
    # Here we log the intent
    logger.info(f"Feed {feed_id} refresh triggered (external API integration point)")


# ════════════════════════════════════════════════════
# URLS
# ════════════════════════════════════════════════════

urlpatterns = [
    path("", FeedListView.as_view(), name="feed-list"),
    path("subscriptions/", FeedSubscriptionListView.as_view(), name="feed-subscriptions"),
    path("subscribe/<str:feed_type>/", ToggleFeedSubscriptionView.as_view(), name="feed-toggle"),
    path("items/", FeedItemsView.as_view(), name="feed-items"),
]
