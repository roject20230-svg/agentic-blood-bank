"""App config for hospital blood requests (urgent requests and their workflow)."""
from django.apps import AppConfig


class BloodRequestsConfig(AppConfig):
    """Registers the blood_requests app (S-08, S-09; FR-45–48)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.blood_requests"
    verbose_name = "Hospital blood requests"
