"""Production-only hardening, applied on top of base.py when DEBUG is off.

Why it is separate: these settings force HTTPS and secure cookies, which would
break `runserver` on http://localhost, so they must never load in development.
"""
import os

from django.core.exceptions import ImproperlyConfigured

from .base import env_list

SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")  # Vercel terminates TLS at its edge
SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 60 * 60 * 24 * 365
SECURE_HSTS_PRELOAD = True  # *.vercel.app is already on the browsers' HSTS preload list
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
CSRF_TRUSTED_ORIGINS = env_list("CSRF_TRUSTED_ORIGINS", "")

# National IDs cannot be stored without the encryption key: refuse to start rather than fail on first sign-up.
if not os.environ.get("FIELD_ENCRYPTION_KEY"):
    raise ImproperlyConfigured("FIELD_ENCRYPTION_KEY must be set in production.")
