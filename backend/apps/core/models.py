"""Shared model building blocks and the audit trail.

Why it exists: every app needs created/updated timestamps and every important
action must leave an audit row (FR-05). Keeping both here avoids each app
re-inventing them.
"""
from __future__ import annotations

from typing import Any

from django.conf import settings
from django.db import models


class TimeStampedModel(models.Model):
    """Abstract base that adds `created_at` and `updated_at` to a model.

    Inherit from it instead of `models.Model` for every business table, so
    lists can be sorted by recency and support can see when a row last changed.
    """

    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class AuditLog(models.Model):
    """One row per important action: who did what, to what, and when (FR-05).

    Rows are append-only. `save()` refuses to update an existing row and
    `delete()` is blocked, because an audit trail that can be edited proves nothing.
    Write rows through `apps.core.services.AuditService`, not directly.
    """

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    action = models.CharField(max_length=60, db_index=True)
    target = models.CharField(max_length=120, blank=True)
    details = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.created_at:%Y-%m-%d %H:%M} {self.action} {self.target}"

    def save(self, *args: Any, **kwargs: Any) -> None:
        """Insert the row; raise if someone tries to change an existing one."""
        if self.pk is not None and not self._state.adding:
            raise ValueError("Audit log rows are append-only.")
        super().save(*args, **kwargs)

    def delete(self, *args: Any, **kwargs: Any) -> tuple[int, dict[str, int]]:
        """Audit rows are never deleted from application code."""
        raise ValueError("Audit log rows cannot be deleted.")


class CentreSettings(models.Model):
    """S-54: blood-bank-wide settings (one row, id=1). Read with `CentreSettings.load()`."""

    #: Donors within this distance of a need may be alerted (used by outreach once donor
    #: locations exist; today donors are matched by governorate).
    alert_radius_km = models.PositiveSmallIntegerField(default=25)
    contact_phone = models.CharField(max_length=20, blank=True)
    contact_email = models.EmailField(blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = "centre settings"
        constraints = [
            models.CheckConstraint(condition=models.Q(id=1), name="centre_settings_single_row"),
            models.CheckConstraint(
                condition=models.Q(alert_radius_km__gte=1, alert_radius_km__lte=200), name="alert_radius_in_range"
            ),
        ]

    def __str__(self) -> str:
        return "Centre settings"

    @classmethod
    def load(cls) -> CentreSettings:
        settings_row, _ = cls.objects.get_or_create(id=1)
        return settings_row
