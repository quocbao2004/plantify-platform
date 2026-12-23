"""
Base settings for Plantify Platform.
Shared across local, test, and production environments.
"""

import os
from datetime import timedelta
from ipaddress import ip_network
from pathlib import Path
from dotenv import load_dotenv

# Base Directory: plantify-platform/backend
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# Load environment variables
load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.getenv("SECRET_KEY", "plantify-core-blueprint-secret-key-change-in-production")
DEBUG = False
ALLOWED_HOSTS = [host.strip() for host in os.getenv("ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if host.strip()]

# Application definition
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "rest_framework_simplejwt",
    'rest_framework.authtoken',
    "corsheaders",
    "django_filters",
    "drf_spectacular",
    'django.contrib.sites',
    'allauth',
    'allauth.account',
    'allauth.socialaccount',
    'allauth.socialaccount.providers.google',
    'dj_rest_auth',
    'dj_rest_auth.registration',
]

LOCAL_APPS = [
    "apps.common",
    "apps.accounts",
    "apps.catalog",
    "apps.orders",
    "apps.rentals",
    "apps.payments",
    "apps.chat",
    "apps.notifications",
    "apps.reviews",
    "apps.consultations",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    'allauth.account.middleware.AccountMiddleware',
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# Custom User Model (Blueprint Rule 5: before first migration)
AUTH_USER_MODEL = "accounts.User"

# Site ID for django.contrib.sites & django-allauth
SITE_ID = 1

# django-allauth Configuration for Email-based Custom User Model (no username field)
ACCOUNT_USER_MODEL_USERNAME_FIELD = None
ACCOUNT_LOGIN_METHODS = {"email"}
ACCOUNT_SIGNUP_FIELDS = ["email*"]
ACCOUNT_UNIQUE_EMAIL = True
ACCOUNT_EMAIL_VERIFICATION = "none"
SOCIALACCOUNT_AUTO_SIGNUP = True
SOCIALACCOUNT_EMAIL_REQUIRED = True
SOCIALACCOUNT_EMAIL_VERIFICATION = "none"
SOCIALACCOUNT_ADAPTER = "apps.accounts.adapters.CustomSocialAccountAdapter"

# dj-rest-auth Configuration (JWT-based session issuing)
REST_AUTH = {
    "USE_JWT": True,
    "JWT_AUTH_COOKIE": None,
    "JWT_AUTH_REFRESH_COOKIE": None,
    "JWT_AUTH_HTTPONLY": False,
    "USER_DETAILS_SERIALIZER": "apps.accounts.serializers.user.UserSerializer",
}

# OAuth Providers
SOCIALACCOUNT_PROVIDERS = {
    "google": {
        "APP": {
            "client_id": os.getenv("GOOGLE_OAUTH_CLIENT_ID", ""),
            "secret": os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", ""),
            "key": "",
        },
        "SCOPE": ["profile", "email"],
        "AUTH_PARAMS": {"access_type": "online"},
    },
}

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# Password Hashers (Secure password_hash algorithms)
PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.PBKDF2PasswordHasher",
    "django.contrib.auth.hashers.PBKDF2SHA1PasswordHasher",
    "django.contrib.auth.hashers.Argon2PasswordHasher",
    "django.contrib.auth.hashers.BCryptSHA256PasswordHasher",
]

# Internationalization: UTC storage, VN display timezone
LANGUAGE_CODE = "vi-vn"
TIME_ZONE = "Asia/Ho_Chi_Minh"
USE_I18N = True
USE_TZ = True

# Static & Media
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [BASE_DIR / "static"] if (BASE_DIR / "static").exists() else []

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"
CHECKOUT_SHIPPING_FEE_VND = max(0, int(os.getenv("CHECKOUT_SHIPPING_FEE_VND", "0")))
VNPAY_TMN_CODE = os.getenv("VNPAY_TMN_CODE", "").strip()
VNPAY_HASH_SECRET = os.getenv("VNPAY_HASH_SECRET", "").strip()
VNPAY_PAYMENT_URL = os.getenv("VNPAY_PAYMENT_URL", "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html").strip()
VNPAY_QUERY_URL = os.getenv("VNPAY_QUERY_URL", "https://sandbox.vnpayment.vn/merchant_webapi/api/transaction")
VNPAY_RETURN_URL = os.getenv("VNPAY_RETURN_URL", "").strip()
VNPAY_ORDERS_URL = os.getenv("VNPAY_ORDERS_URL", "").strip()

# Email configuration (Gmail SMTP when credentials are provided, console fallback in local dev)
EMAIL_HOST = os.getenv("EMAIL_HOST", "smtp.gmail.com").strip()
EMAIL_PORT = int(os.getenv("EMAIL_PORT", "587"))
EMAIL_USE_TLS = os.getenv("EMAIL_USE_TLS", "true").lower() == "true"
EMAIL_TIMEOUT = 10
EMAIL_HOST_USER = os.getenv("EMAIL_HOST_USER", "").strip()
EMAIL_HOST_PASSWORD = os.getenv("EMAIL_HOST_PASSWORD", "").strip()
DEFAULT_FROM_EMAIL = os.getenv("DEFAULT_FROM_EMAIL", "").strip() or EMAIL_HOST_USER or "no-reply@kbplants.vn"
EMAIL_BACKEND = os.getenv(
    "EMAIL_BACKEND",
    "django.core.mail.backends.smtp.EmailBackend"
    if (EMAIL_HOST_USER and EMAIL_HOST_PASSWORD)
    else "django.core.mail.backends.console.EmailBackend",
).strip()

# Đường dẫn trang web khách (dùng trong email đặt lại mật khẩu); link hết hạn sau 1 giờ.
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000").strip()
PASSWORD_RESET_TIMEOUT = int(os.getenv("PASSWORD_RESET_TIMEOUT", str(60 * 60)))

# Storefront chat
CHAT_ENABLED = os.getenv("CHAT_ENABLED", "true").lower() == "true"
CHAT_REDIS_URL = os.getenv("CHAT_REDIS_URL", "").strip()
CHAT_TRUSTED_PROXIES = tuple(
    ip_network(network.strip()) for network in os.getenv("CHAT_TRUSTED_PROXIES", "").split(",") if network.strip()
)
CHAT_REQUESTS_PER_MINUTE = max(1, int(os.getenv("CHAT_REQUESTS_PER_MINUTE", "15")))
CHAT_GEMINI_DAILY_LIMIT = max(0, int(os.getenv("CHAT_GEMINI_DAILY_LIMIT", "500")))
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
# How catalog edits reach the chat vector index: async (background thread), inline, or off.
CHAT_VECTOR_SYNC = os.getenv("CHAT_VECTOR_SYNC", "async").strip().lower()
if CHAT_VECTOR_SYNC not in {"async", "inline", "off"}:
    CHAT_VECTOR_SYNC = "async"
CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
    "chat": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "plantify-chat",
    },
}
if CHAT_REDIS_URL:
    CACHES["chat"] = {
        "BACKEND": "django.core.cache.backends.redis.RedisCache",
        "LOCATION": CHAT_REDIS_URL,
        "KEY_PREFIX": "plantify-chat",
        "OPTIONS": {"socket_connect_timeout": 1, "socket_timeout": 1},
    }

# Django REST Framework
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": (
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ),
    "DEFAULT_PERMISSION_CLASSES": (
        "rest_framework.permissions.IsAuthenticatedOrReadOnly",
    ),
    "DEFAULT_PAGINATION_CLASS": "config.pagination.StandardResultsSetPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_FILTER_BACKENDS": (
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ),
    "EXCEPTION_HANDLER": "config.exceptions.global_exception_handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

# Simple JWT
access_lifetime = int(os.getenv("JWT_ACCESS_TOKEN_LIFETIME_MINUTES", "60"))
refresh_lifetime = int(os.getenv("JWT_REFRESH_TOKEN_LIFETIME_DAYS", "7"))

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=access_lifetime),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=refresh_lifetime),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": False,
    "AUTH_HEADER_TYPES": ("Bearer",),
}

# CORS
CORS_ALLOW_CREDENTIALS = True
# Để trình duyệt đọc được tên file khi tải báo cáo Excel.
CORS_EXPOSE_HEADERS = ["Content-Disposition"]
cors_origins = os.getenv("CORS_ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173")
CORS_ALLOWED_ORIGINS = [origin.strip() for origin in cors_origins.split(",") if origin.strip()]

# OpenAPI / Swagger
SPECTACULAR_SETTINGS = {
    "TITLE": "Plantify API Documentation",
    "DESCRIPTION": "Plantify Platform - Buy & Rent Ornamental Plants REST API",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}
SITE_ID = 1
# Structured Logging
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "[{asctime}] [{levelname}] [{name}:{lineno}] {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "loggers": {
        "django": {
            "handlers": ["console"],
            "level": os.getenv("DJANGO_LOG_LEVEL", "INFO"),
            "propagate": False,
        },
        "plantify": {
            "handlers": ["console"],
            "level": "INFO",
            "propagate": False,
        },
    },
}


# Đồng hồ demo (trình bày luận văn): DEMO_MODE=True cho phép quản lý tua ngày của hệ thống.
# Cài ở đây, trước khi nạp model, để cả giá trị mặc định kiểu ``default=timezone.now`` cũng theo đồng hồ này.
DEMO_MODE = os.getenv("DEMO_MODE", "False").strip().lower() in ("1", "true", "yes")
DEMO_CLOCK_FILE = BASE_DIR / os.getenv("DEMO_CLOCK_FILE", ".demo_clock.json")

from apps.common import demo_clock  # noqa: E402

demo_clock.install(DEMO_CLOCK_FILE if DEMO_MODE else None)
