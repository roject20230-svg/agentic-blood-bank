"""
Base Django settings shared by every environment (dev, CI, production).

Loaded through config/settings/__init__.py, which adds production.py on top
when DEBUG is off.

Every secret or environment-specific value comes from environment variables
(.env locally, Render/GitHub settings in production). Nothing secret lives in code.
"""
import os
from datetime import timedelta
from pathlib import Path

import dj_database_url
from django.core.exceptions import ImproperlyConfigured

BASE_DIR = Path(__file__).resolve().parent.parent.parent


def env_bool(name: str, default: bool = False) -> bool:
    """Read a true/false environment variable (accepts 1/true/yes/on)."""
    return os.environ.get(name, str(default)).lower() in {"1", "true", "yes", "on"}


def env_list(name: str, default: str = "") -> list[str]:
    """Read a comma-separated environment variable as a list of non-empty strings."""
    return [v.strip() for v in os.environ.get(name, default).split(",") if v.strip()]


DEBUG = env_bool("DJANGO_DEBUG", False)

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG:
        SECRET_KEY = "dev-only-insecure-key-never-use-in-production"  # noqa: S105 — used only when DEBUG=True
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set in production.")

ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")

# Vercel sets VERCEL=1 inside its serverless functions (our free production host).
ON_VERCEL = bool(os.environ.get("VERCEL"))
# DEMO_MODE: the public deployment holds only SYNTHETIC data (graduation demo).
# It is reported by GET /api/health/ so the website can label itself as a demo.
DEMO_MODE = env_bool("DEMO_MODE", False)

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # third party
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "corsheaders",
    "django_filters",
    # our apps
    "apps.accounts",
    "apps.core",
    "apps.donors",
    "apps.inventory",
    "apps.blood_requests",
    "apps.notifications",
    "apps.ai_agents",
    "apps.places",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

# --- Database: local Docker Postgres, or Neon in production (DATABASE_URL) ---
DATABASES = {
    "default": dj_database_url.config(
        default="postgres://bloodbank:bloodbank@localhost:5432/bloodbank",
        # Serverless functions are short-lived: open a fresh connection per request (Neon pools them).
        conn_max_age=0 if ON_VERCEL else 600,
        ssl_require=not DEBUG,
    )
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 10}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# --- Languages: English + Arabic ---
LANGUAGE_CODE = "en"
LANGUAGES = [("en", "English"), ("ar", "العربية")]
TIME_ZONE = "Africa/Cairo"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}
if ON_VERCEL:
    # No collectstatic step on Vercel: WhiteNoise serves admin/DRF files straight from the installed apps.
    STORAGES["staticfiles"] = {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}
    WHITENOISE_USE_FINDERS = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# --- API ---
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.core.pagination.StandardPagination",
    "PAGE_SIZE": 20,
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    # "auth" guards login/refresh against password guessing.
    "DEFAULT_THROTTLE_RATES": {
        "anon": "60/min",
        "user": "300/min",
        "auth": "10/min",
        # Token refresh happens on every reload/tab; it only accepts a valid refresh token,
        # so it gets its own, higher limit (sharing "auth" logged busy staff out).
        "token_refresh": "60/min",
        # Public forms that create rows (donor sign-up, van reports, urgent requests): anti-spam.
        "public_forms": "30/hour",
        # Website chatbot (FR-61): each question may call a free-tier LLM, so keep it modest.
        "assistant": "30/hour",
    },
    # One error shape for the whole API: {"error": {"code", "message", "details"}}.
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),   # NFR: session ends after 30 min
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
    "UPDATE_LAST_LOGIN": False,  # AuthService.login updates it itself
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Agentic Based Blood Bank API",
    "DESCRIPTION": "REST API for donors, inventory, hospital requests, notifications and AI agents.",
    "VERSION": "0.4.0",
    # Several models have "status"/"kind" fields; give each choice set its own enum name in the docs.
    "ENUM_NAME_OVERRIDES": {
        "BloodUnitStatusEnum": "apps.inventory.models.BloodUnit.Status",
        "HospitalRequestStatusEnum": "apps.blood_requests.models.HospitalRequest.Status",
        "VanReportStatusEnum": "apps.places.models.VanReport.Status",
        "OutreachStatusEnum": "apps.notifications.models.OutreachCampaign.Status",
        "OutreachKindEnum": "apps.notifications.models.OutreachCampaign.Kind",
        "NotificationKindEnum": "apps.notifications.models.Notification.Kind",
        "PlaceKindEnum": ["centre", "mobile"],
    },
}

CORS_ALLOWED_ORIGINS = env_list("CORS_ALLOWED_ORIGINS", "http://localhost:5173")

# --- Celery (local dev). Production runs daily jobs via GitHub Actions → /api/jobs/run-daily/ ---
CELERY_BROKER_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")
CELERY_TIMEZONE = TIME_ZONE

# --- Integrations (read from env, never hard-coded) ---
JOBS_TOKEN = os.environ.get("JOBS_TOKEN", "")
# Fernet key for national IDs. Generate one with:
#   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
FIELD_ENCRYPTION_KEY = os.environ.get("FIELD_ENCRYPTION_KEY", "")

# --- Email (password reset). Console in development; any free SMTP provider in production. ---
# With no provider configured (no EMAIL_BACKEND / EMAIL_HOST), emails are written to the log
# instead of failing; a warning is logged at start-up (see apps.core.apps).
EMAIL_HOST = os.environ.get("EMAIL_HOST", "")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = env_bool("EMAIL_USE_TLS", True)
EMAIL_BACKEND = os.environ.get(
    "EMAIL_BACKEND",
    "django.core.mail.backends.smtp.EmailBackend" if EMAIL_HOST else "django.core.mail.backends.console.EmailBackend",
)
EMAIL_IS_CONSOLE_FALLBACK = not DEBUG and EMAIL_BACKEND.endswith("console.EmailBackend")
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "no-reply@bloodbank.example")
# Public website address, used to build links in emails (e.g. password reset).
# WhatsApp Cloud API, free test number: only ever sends to the team's own phones (docs/whatsapp.md).
WHATSAPP_TOKEN = os.environ.get("WHATSAPP_TOKEN", "")
WHATSAPP_PHONE_NUMBER_ID = os.environ.get("WHATSAPP_PHONE_NUMBER_ID", "")
WHATSAPP_TEST_NUMBERS = env_list("WHATSAPP_TEST_NUMBERS")
# Demo site only: the team's own addresses that really receive donor emails (docs/email.md).
MESSAGE_TEST_EMAILS = [e.lower() for e in env_list("MESSAGE_TEST_EMAILS")]
# WhatsApp by QR code: the secret shared with whatsapp-bridge/ (empty = feature off).
WHATSAPP_LINK_TOKEN = os.environ.get("WHATSAPP_LINK_TOKEN", "")
WHATSAPP_API_VERSION = os.environ.get("WHATSAPP_API_VERSION", "v23.0")

FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")
PASSWORD_RESET_TIMEOUT = 30 * 60  # 30 minutes, as promised on S-05
LLM_PROVIDER = os.environ.get("LLM_PROVIDER", "groq")
GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://localhost:11434")


# --- Logging: plain console output, collected by Vercel/Docker ---
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"plain": {"format": "%(asctime)s %(levelname)s %(name)s: %(message)s"}},
    "handlers": {"console": {"class": "logging.StreamHandler", "formatter": "plain"}},
    "root": {"handlers": ["console"], "level": os.environ.get("LOG_LEVEL", "INFO")},
}


# FR-02b: when True, the admin who approves a team access request must be a different admin
# from the one who verified it by phone (two people agree). Off by default: the demo has one admin.
ACCESS_REQUEST_FOUR_EYES = env_bool("ACCESS_REQUEST_FOUR_EYES", False)

# FR-01b: team accounts (staff, lab, admin, hospital) log in with a password AND a 6-digit code
# from an authenticator app. Donors and the team's shared demo logins skip it.
TEAM_MFA_REQUIRED = env_bool("TEAM_MFA_REQUIRED", True)
