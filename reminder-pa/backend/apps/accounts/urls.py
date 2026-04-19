from django.urls import path
from apps.accounts import views
from rest_framework_simplejwt.views import TokenRefreshView

urlpatterns = [
    path("register/", views.RegisterView.as_view(), name="register"),
    path("login/", views.LoginView.as_view(), name="login"),
    path("logout/", views.LogoutView.as_view(), name="logout"),
    path("me/", views.MeView.as_view(), name="me"),
    path("token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("verify-email/<str:token>/", views.verify_email, name="verify_email"),
    path("dashboard/stats/", views.dashboard_stats, name="dashboard_stats"),
]
