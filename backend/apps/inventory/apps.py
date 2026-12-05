"""App config for inventory: blood stock (units come in the inventory sprint)."""
from django.apps import AppConfig


class InventoryConfig(AppConfig):
    """Registers the inventory app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.inventory"
    verbose_name = "Blood units & inventory"
