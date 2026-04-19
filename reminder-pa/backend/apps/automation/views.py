"""Reminder.PA — Automation Views, Serializers, URLs"""
from rest_framework import generics, permissions
from rest_framework.response import Response
from rest_framework.views import APIView
from django.utils import timezone

from .models import Bill, Order, BillPaymentLog


# ─── Serializers ──────────────────────────────────────────────
from rest_framework import serializers


class BillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bill
        fields = [
            "id", "name", "bill_type", "amount", "currency",
            "due_day", "next_payment_date", "is_active",
            "last_paid_at", "notes", "created_at",
        ]
        read_only_fields = ["id", "last_paid_at", "created_at"]


class BillPaymentLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = BillPaymentLog
        fields = ["id", "amount", "status", "executed_at", "error_message"]


class OrderSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = [
            "id", "title", "description", "provider", "provider_product_url",
            "amount", "currency", "delivery_address", "scheduled_delivery_at",
            "status", "tracking_number", "tracking_url",
            "notes", "created_at", "executed_at",
        ]
        read_only_fields = ["id", "status", "tracking_number", "tracking_url", "executed_at", "created_at"]


# ─── Permission mixin ─────────────────────────────────────────
class PremiumRequired(permissions.BasePermission):
    message = "Cette fonctionnalité est réservée aux utilisateurs Premium."

    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_premium


# ─── Views ────────────────────────────────────────────────────
class BillListCreateView(generics.ListCreateAPIView):
    serializer_class = BillSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return self.request.user.bills.order_by("next_payment_date")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class BillDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = BillSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return self.request.user.bills.all()


class BillPaymentLogsView(generics.ListAPIView):
    serializer_class = BillPaymentLogSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        bill_id = self.kwargs["bill_id"]
        return BillPaymentLog.objects.filter(
            bill__owner=self.request.user, bill_id=bill_id
        )


class OrderListCreateView(generics.ListCreateAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return self.request.user.orders.order_by("scheduled_delivery_at")

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class OrderDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = OrderSerializer
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get_queryset(self):
        return self.request.user.orders.all()


class AutomationSummaryView(APIView):
    permission_classes = [permissions.IsAuthenticated, PremiumRequired]

    def get(self, request):
        now = timezone.now()
        bills = request.user.bills.filter(is_active=True)
        upcoming_bills = bills.filter(next_payment_date__lte=now.date() + timezone.timedelta(days=30))
        total_monthly = sum(b.amount for b in upcoming_bills)

        return Response({
            "active_bills": bills.count(),
            "upcoming_this_month": upcoming_bills.count(),
            "total_monthly_amount": float(total_monthly),
            "pending_orders": request.user.orders.filter(status="pending").count(),
        })


# ─── URLs ─────────────────────────────────────────────────────
from django.urls import path

urlpatterns = [
    path("bills/", BillListCreateView.as_view(), name="bill-list"),
    path("bills/<uuid:pk>/", BillDetailView.as_view(), name="bill-detail"),
    path("bills/<uuid:bill_id>/logs/", BillPaymentLogsView.as_view(), name="bill-logs"),
    path("orders/", OrderListCreateView.as_view(), name="order-list"),
    path("orders/<uuid:pk>/", OrderDetailView.as_view(), name="order-detail"),
    path("summary/", AutomationSummaryView.as_view(), name="automation-summary"),
]
