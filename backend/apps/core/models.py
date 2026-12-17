"""Shared model building blocks and the audit trail.

Why it exists: every app needs created/updated timestamps and every important
action must leave an audit row (FR-05). Keeping both here avoids each app
re-inventing them.
"""
from __future__ import annotations

from datetime import date, timedelta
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

    #: FR-47: for an urgent request, only donors within this distance of the hospital are
    #: proposed (donor's shared location, else the centre of their governorate).
    alert_radius_km = models.PositiveSmallIntegerField(default=25)
    contact_phone = models.CharField(max_length=20, blank=True)
    contact_email = models.EmailField(blank=True)
    #: FR-59 eligibility rules, set by the admin: days between two whole-blood donations
    #: (Egyptian practice: 3 months for men, 4 months for women).
    interval_days_male = models.PositiveSmallIntegerField(default=90)
    interval_days_female = models.PositiveSmallIntegerField(default=120)
    #: FR-11: remind donors by message when they may donate again.
    reminders_enabled = models.BooleanField(default=True)
    #: AI agent autonomy: on a CRITICAL shortage (or a confirmed urgent request without stock),
    #: the agent sends the donor alert itself instead of waiting for a human, to at most
    #: agent_auto_max_donors donors. Off = every alert waits for staff approval (FR-34).
    agent_auto_send = models.BooleanField(default=True)
    agent_auto_max_donors = models.PositiveSmallIntegerField(default=20)
    #: From which risk level the agent sends by itself: "medium" (any group running low, the
    #: default), "high", or "critical" only. Lower levels stay drafts for staff.
    agent_auto_min_level = models.CharField(
        max_length=10,
        choices=[("medium", "Any group running low"), ("high", "High and critical"), ("critical", "Critical only")],
        default="medium",
    )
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


def donation_interval_days(sex: str, settings_row: CentreSettings | None = None) -> int:
    """FR-59: days a donor of this sex waits between two donations (admin setting)."""
    row = settings_row or CentreSettings.load()
    return row.interval_days_female if sex == "female" else row.interval_days_male


def rested_since_last_donation(field: str, *, today: date | None = None) -> models.Q:
    """Filter: the donor's last donation (annotated as `field`) is at least their interval ago (FR-59)."""
    from django.utils import timezone

    today = today or timezone.localdate()
    row = CentreSettings.load()
    female = models.Q(sex="female", **{f"{field}__lte": today - timedelta(days=row.interval_days_female)})
    male = ~models.Q(sex="female") & models.Q(**{f"{field}__lte": today - timedelta(days=row.interval_days_male)})
    return female | male


class AccessRequest(TimeStampedModel):
    """A request for a team account (blood bank staff, lab or hospital requester), FR-02b.

    Nobody gets a team account by signing up. The person fills the public form, then an
    admin verifies them by calling the workplace's OFFICIAL number (stored in the system,
    never the number the person typed), checks the medical licence when given, and only
    then approves. Approval creates the account and emails a one-time link to choose a
    password. Every step is audited.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for verification"
        VERIFIED = "verified", "Verified by phone, waiting for approval"
        APPROVED = "approved", "Approved, account created"
        REJECTED = "rejected", "Rejected"

    class Role(models.TextChoices):
        """The team roles a person may ask for (admin is never requested from outside)."""

        STAFF = "staff", "Blood bank staff"
        LAB = "lab", "Lab technician"
        REQUESTER = "requester", "Hospital requester"

    code = models.CharField(max_length=20, unique=True)
    full_name = models.CharField(max_length=120)
    job_title = models.CharField(max_length=80)
    role = models.CharField(max_length=20, choices=Role.choices)
    #: Required for hospital requesters; staff and lab work at this blood bank.
    hospital = models.ForeignKey(
        "blood_requests.Hospital", null=True, blank=True, on_delete=models.PROTECT, related_name="access_requests"
    )
    department = models.CharField(max_length=80, blank=True)
    work_email = models.EmailField()
    work_phone = models.CharField(max_length=20)
    #: Medical syndicate / professional licence number, checked by the admin on the official site.
    licence_number = models.CharField(max_length=30, blank=True)
    preferred_language = models.CharField(max_length=2, default="ar")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING, db_index=True)

    # Verification by phone (step 1, by an admin).
    official_phone_called = models.CharField(max_length=20, blank=True)
    confirmed_by_name = models.CharField(max_length=120, blank=True)
    confirmed_by_title = models.CharField(max_length=80, blank=True)
    licence_checked = models.BooleanField(default=False)
    verification_notes = models.TextField(blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    verified_at = models.DateTimeField(null=True, blank=True)

    # Decision (step 2).
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    rejection_reason = models.TextField(blank=True)
    account = models.OneToOneField(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="access_request"
    )

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.code} {self.full_name} ({self.status})"
