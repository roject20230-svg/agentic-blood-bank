"""App config for places: the donation centre, official mobile units, their visits and van reports."""
from django.apps import AppConfig


class PlacesConfig(AppConfig):
    """Registers the places app (S-06, S-07; FR-41–44)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.places"
    verbose_name = "Donation places & mobile units"
