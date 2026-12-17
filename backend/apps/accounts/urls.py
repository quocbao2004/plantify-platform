from django.urls import path
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from apps.accounts.views.auth import (
    ChangePasswordView,
    ForgotPasswordView,
    LoginView,
    ResetPasswordView,
    RegisterView,
    SocialAuthInterfaceView,
    GoogleLoginView,
)
from apps.accounts.views.profile import (
    ProfilePhoneOtpRequestView,
    ProfilePhoneOtpVerifyView,
    ProfileView,
)
from apps.accounts.views.admin_users import (
    AdminStaffDetailView,
    AdminStaffListView,
    AdminUserDetailView,
    AdminUserListView,
)
from apps.accounts.views.admin_dashboard import AdminDashboardSummaryView, AdminSidebarCountsView

app_name = "accounts"

urlpatterns = [
    # Auth Endpoints
    path("login/", LoginView.as_view(), name="login"),
    path("register/", RegisterView.as_view(), name="register-direct"),
    path("refresh/", TokenRefreshView.as_view(), name="token-refresh-direct"),
    path("auth/login/", LoginView.as_view(), name="auth-login"),
    path("auth/register/", RegisterView.as_view(), name="register"),
    path("auth/token/", TokenObtainPairView.as_view(), name="token-obtain"),
    path("auth/token/refresh/", TokenRefreshView.as_view(), name="token-refresh"),
    # Social OAuth Endpoints
    path("auth/social/", SocialAuthInterfaceView.as_view(), name="social-auth-interface"),
    path("auth/social/google/", GoogleLoginView.as_view(), name="social-google"),
    # Profile
    path("auth/password/forgot/", ForgotPasswordView.as_view(), name="password-forgot"),
    path("auth/password/reset/", ResetPasswordView.as_view(), name="password-reset"),
    path("me/", ProfileView.as_view(), name="profile"),
    path("me/password/", ChangePasswordView.as_view(), name="password-change"),
    path("me/phone-otp/request/", ProfilePhoneOtpRequestView.as_view(), name="profile-phone-otp-request"),
    path("me/phone-otp/verify/", ProfilePhoneOtpVerifyView.as_view(), name="profile-phone-otp-verify"),
    # Admin User Management
    path("admin/dashboard/", AdminDashboardSummaryView.as_view(), name="admin-dashboard-summary"),
    path("admin/sidebar-counts/", AdminSidebarCountsView.as_view(), name="admin-sidebar-counts"),
    path("admin/users/", AdminUserListView.as_view(), name="admin-user-list"),
    path("admin/users/<uuid:id>/", AdminUserDetailView.as_view(), name="admin-user-detail"),
    path("admin/staff/", AdminStaffListView.as_view(), name="admin-staff-list"),
    path("admin/staff/<uuid:id>/", AdminStaffDetailView.as_view(), name="admin-staff-detail"),
]
