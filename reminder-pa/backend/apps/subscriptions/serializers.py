"""Reminder.PA — Subscriptions Serializers"""
from rest_framework import serializers
from .models import Plan, Subscription, Payment


class PlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plan
        fields = [
            "id", "plan_type", "name", "price_monthly",
            "features", "max_reminders", "max_sms_per_month",
            "has_ai", "has_sms", "has_calls",
            "has_automation", "has_assistant", "has_organizations",
        ]


class SubscriptionSerializer(serializers.ModelSerializer):
    plan = PlanSerializer(read_only=True)

    class Meta:
        model = Subscription
        fields = [
            "id", "plan", "status", "current_period_start",
            "current_period_end", "cancel_at_period_end", "created_at",
        ]


class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = [
            "id", "amount", "currency", "status",
            "description", "stripe_invoice_id", "created_at",
        ]
