"""App config for donors: profiles, donations and the eligibility rules."""
from django.apps import AppConfig


class DonorsConfig(AppConfig):
    """Registers the donors app (S-02, S-03; FR-07, FR-10, FR-11)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.donors"
    verbose_name = "Donors"
