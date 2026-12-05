"""App config for accounts: users, roles, JWT auth and permissions."""
from django.apps import AppConfig


class AccountsConfig(AppConfig):
    """Registers the accounts app."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.accounts"
    verbose_name = "Accounts & roles"
