"""App config for notifications: in-app notifications, donor outreach and the message queue."""
from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    """Registers the notifications app (FR-34, S-38, S-60)."""

    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.notifications"
    verbose_name = "Notifications & outreach"
