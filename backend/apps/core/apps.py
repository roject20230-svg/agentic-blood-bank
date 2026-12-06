"""App config for core: shared base classes, audit log, health check and daily jobs."""
import logging

from django.apps import AppConfig
from django.conf import settings


class CoreConfig(AppConfig):
    """Registers the core app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    verbose_name = "Core (audit, health, jobs)"

    def ready(self) -> None:
        """Warn once at start-up when production has no email provider (console fallback)."""
        if getattr(settings, "EMAIL_IS_CONSOLE_FALLBACK", False):
            logging.getLogger("apps.core").warning(
                "No email provider configured (EMAIL_HOST is empty): emails such as password-reset "
                "links are written to the server log instead of being sent."
            )
