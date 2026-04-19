"""Reminder.PA — URL Configuration"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView

urlpatterns = [
    # Admin
    path("admin/", admin.site.urls),

    # API v1
    path("api/", include([
        # Auth
        path("auth/", include("apps.accounts.urls")),

        # Core features
        path("reminders/", include("apps.reminders.urls")),
        path("messages/", include("apps.messages.urls")),
        path("contacts/", include("apps.contacts.urls")),
        path("organizations/", include("apps.organizations.urls")),

        # Premium
        path("subscriptions/", include("apps.subscriptions.urls")),
        path("automation/", include("apps.automation.urls")),
        path("feeds/", include("apps.feeds.urls")),

        # Assistant PA (Premium)
        path("assistant/", include("apps.assistant.urls")),

        # OpenAPI docs
        path("schema/", SpectacularAPIView.as_view(), name="schema"),
        path("docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
        path("redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    ])),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)
