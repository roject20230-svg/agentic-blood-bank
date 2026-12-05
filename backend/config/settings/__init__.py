"""Settings entry point (`DJANGO_SETTINGS_MODULE=config.settings`).

base.py holds everything shared; production.py adds HTTPS/cookie hardening
only when DJANGO_DEBUG is off. Every secret comes from environment variables.
"""
from .base import *  # noqa: F403
from .base import DEBUG

if not DEBUG:
    from .production import *  # noqa: F403
