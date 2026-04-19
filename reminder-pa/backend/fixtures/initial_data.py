# ════════════════════════════════════════════════════
# Reminder.PA — Initial Data Fixture
# Run: python manage.py loaddata fixtures/initial_data.json
# ════════════════════════════════════════════════════

# This file documents the Django management command to
# create initial plans. Run after migrations:
#
#   python manage.py create_initial_plans
#
# ─────────────────────────────────────────────────────
# Management command: apps/subscriptions/management/commands/create_initial_plans.py

COMMAND_CODE = """
from django.core.management.base import BaseCommand
from django.conf import settings
from apps.subscriptions.models import Plan, PlanType


class Command(BaseCommand):
    help = "Create initial subscription plans"

    def handle(self, *args, **options):
        plans = [
            {
                "plan_type": PlanType.FREE,
                "name": "Gratuit",
                "price_monthly": 0,
                "stripe_price_id": "",
                "max_reminders": 5,
                "max_sms_per_month": 0,
                "has_ai": False,
                "has_sms": False,
                "has_calls": False,
                "has_automation": False,
                "has_assistant": False,
                "has_organizations": False,
                "features": {
                    "reminders": "5 rappels/mois",
                    "email": "Notifications email",
                    "sms": False,
                    "ai": False,
                },
            },
            {
                "plan_type": PlanType.PREMIUM_PERSONAL,
                "name": "Premium Personnel",
                "price_monthly": 9,
                "stripe_price_id": settings.STRIPE_PRICE_IDS.get("premium_personal", ""),
                "max_reminders": -1,
                "max_sms_per_month": -1,
                "has_ai": True,
                "has_sms": True,
                "has_calls": True,
                "has_automation": True,
                "has_assistant": True,
                "has_organizations": False,
                "features": {
                    "reminders": "Rappels illimités",
                    "email": "Email + SMS illimités",
                    "ai": "Messages IA illimités",
                    "calls": "Appels vocaux auto",
                    "automation": "Paiements automatiques",
                    "assistant": "Assistant PA (Chat + Voix)",
                },
            },
            {
                "plan_type": PlanType.PREMIUM_ORG,
                "name": "Premium Organisation",
                "price_monthly": 49,
                "stripe_price_id": settings.STRIPE_PRICE_IDS.get("premium_org", ""),
                "max_reminders": -1,
                "max_sms_per_month": -1,
                "has_ai": True,
                "has_sms": True,
                "has_calls": True,
                "has_automation": True,
                "has_assistant": True,
                "has_organizations": True,
                "features": {
                    "everything": "Tout Premium",
                    "orgs": "Organisations illimitées",
                    "broadcast": "Envois de masse",
                    "rbac": "Gestion des rôles",
                    "analytics": "Dashboard analytics",
                },
            },
        ]

        for plan_data in plans:
            plan, created = Plan.objects.update_or_create(
                plan_type=plan_data["plan_type"],
                defaults=plan_data,
            )
            status = "Created" if created else "Updated"
            self.stdout.write(f"{status}: {plan.name}")

        self.stdout.write(self.style.SUCCESS("Initial plans created successfully."))
"""

# ─────────────────────────────────────────────────────
# Feed types initial data
FEED_TYPES_COMMAND = """
from django.core.management.base import BaseCommand
from apps.feeds.views import Feed, FeedType


class Command(BaseCommand):
    help = "Create initial feed types"

    FEEDS = [
        {"feed_type": FeedType.CAR_FOR_SALE, "name": "Voitures à vendre", "icon": "🚗"},
        {"feed_type": FeedType.HOUSE_FOR_SALE, "name": "Maisons à vendre", "icon": "🏡"},
        {"feed_type": FeedType.APARTMENT_RENTAL, "name": "Appartements à louer", "icon": "🏠"},
        {"feed_type": FeedType.GARAGE_SALE, "name": "Ventes de garage", "icon": "🏷️"},
        {"feed_type": FeedType.JOB_POSTING, "name": "Offres d'emploi", "icon": "💼"},
        {"feed_type": FeedType.COLOCATION, "name": "Colocation", "icon": "🤝"},
        {"feed_type": FeedType.LOCAL_OPPORTUNITY, "name": "Opportunités locales", "icon": "📍"},
    ]

    def handle(self, *args, **options):
        for feed_data in self.FEEDS:
            feed, created = Feed.objects.update_or_create(
                feed_type=feed_data["feed_type"],
                defaults={**feed_data, "is_active": True},
            )
            status = "Created" if created else "Updated"
            self.stdout.write(f"{status}: {feed.name}")

        self.stdout.write(self.style.SUCCESS("Feeds initialized."))
"""

print("Initial data fixture documentation loaded.")
print("Run: python manage.py create_initial_plans")
