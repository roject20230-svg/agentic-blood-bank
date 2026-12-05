"""App config for core: shared base classes, audit log, health check and daily jobs."""
from django.apps import AppConfig


class CoreConfig(AppConfig):
    """Registers the core app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.core"
    verbose_name = "Core (audit, health, jobs)"
