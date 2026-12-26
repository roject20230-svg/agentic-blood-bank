"""Hospitals, their staff, routine requests and public urgent requests (S-08/S-09, S-20…S-23, S-35/S-36; FR-45–48).

A request moves through fixed stages; every change adds an UrgentRequestEvent,
which is both the audit history and the timeline shown on the live status page.
No patient name is ever stored: only the hospital's file number.
"""
from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import F, Q

from apps.core.models import TimeStampedModel
from apps.core.reference import GOVERNORATES, BloodGroup


class Hospital(TimeStampedModel):
    """A hospital allowed to send urgent requests. `slug` is the public id used by the API."""

    slug = models.SlugField(max_length=40, unique=True)
    name_en = models.CharField(max_length=120)
    name_ar = models.CharField(max_length=120)
    #: The hospital's official switchboard number, entered by the admin (never by a requester).
    #: Team access requests are verified by calling THIS number, not the one the person typed.
    phone = models.CharField(max_length=20, blank=True)
    #: Where the hospital (and its blood bank) is. Urgent-alert donors are chosen within
    #: CentreSettings.alert_radius_km of these coordinates (FR-47); the address is put in the
    #: donor message so donors go to the hospital's blood bank, not the main centre.
    governorate = models.CharField(max_length=30, choices=GOVERNORATES, blank=True)
    address_en = models.CharField(max_length=200, blank=True)
    address_ar = models.CharField(max_length=200, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["name_en"]

    def __str__(self) -> str:
        return self.name_en


class HospitalStaffProfile(models.Model):
    """Links a "requester" user to the hospital they work for (they only see that hospital's data)."""

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="hospital_profile")
    hospital = models.ForeignKey(Hospital, on_delete=models.PROTECT, related_name="staff")

    def __str__(self) -> str:
        return f"{self.user} @ {self.hospital}"


class UrgentRequest(TimeStampedModel):
    """One urgent request for blood components."""

    class Component(models.TextChoices):
        WHOLE = "whole", "Whole blood"
        RBC = "rbc", "Red cells"
        PLATELETS = "platelets", "Platelets"
        PLASMA = "plasma", "Plasma"

    class Urgency(models.TextChoices):
        CRITICAL = "critical", "Critical (6 h)"
        URGENT = "urgent", "Urgent (24 h)"
        PLANNED = "planned", "Planned (3 days)"

    class Stage(models.TextChoices):
        """Order matters: a request only moves forward (see services.UrgentRequestWorkflow)."""

        RECEIVED = "received", "Received"
        VERIFIED = "verified", "Verified with hospital"
        MATCHING = "matching", "Preparing units"
        READY = "ready", "Units ready"
        DELIVERED = "delivered", "Delivered"

    MAX_UNITS = 10

    code = models.CharField(max_length=16, unique=True)
    hospital = models.ForeignKey(Hospital, on_delete=models.PROTECT, related_name="urgent_requests")
    ward = models.CharField(max_length=80)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, db_index=True)
    component = models.CharField(max_length=10, choices=Component.choices)
    units = models.PositiveSmallIntegerField()
    urgency = models.CharField(max_length=10, choices=Urgency.choices)
    needed_by = models.DateTimeField()
    patient_ref = models.CharField(max_length=40, help_text="Hospital file number. Never a patient name.")
    notes = models.TextField(blank=True, max_length=1000)
    contact_name = models.CharField(max_length=80)
    contact_phone = models.CharField(max_length=20)
    doctor_confirmed = models.BooleanField()
    stage = models.CharField(max_length=10, choices=Stage.choices, default=Stage.RECEIVED, db_index=True)
    rejected = models.BooleanField(default=False)
    units_ready = models.PositiveSmallIntegerField(default=0)
    #: S-23: the named hospital confirmed in its dashboard that it really sent this request.
    hospital_confirmed_at = models.DateTimeField(null=True, blank=True)
    hospital_confirmed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(condition=Q(units__gte=1, units__lte=10), name="urgent_units_1_to_10"),
            models.CheckConstraint(condition=Q(units_ready__lte=F("units")), name="urgent_ready_not_above_requested"),
            models.CheckConstraint(condition=Q(doctor_confirmed=True), name="urgent_doctor_confirmed"),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.blood_group} x{self.units} ({self.stage})"


class UrgentRequestEvent(models.Model):
    """A step in a request's life: a stage reached, or the rejection. Append-only."""

    REJECTED = "rejected"

    request = models.ForeignKey(UrgentRequest, on_delete=models.CASCADE, related_name="events")
    stage = models.CharField(max_length=10)  # a Stage value or "rejected"
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    note = models.CharField(max_length=500, blank=True)
    at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["at", "pk"]

    def __str__(self) -> str:
        return f"{self.request.code}: {self.stage}"


class HospitalRequest(TimeStampedModel):
    """A request the blood bank processes: suggest units, reserve them, issue them (S-35).

    Created by a hospital requester (S-21) or by staff verifying a public urgent request
    (then `source_urgent` is set and its public status follows this request).
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting"
        PARTIAL = "partial", "Partly reserved"
        RESERVED = "reserved", "Units reserved"
        ISSUED = "issued", "Issued"
        REJECTED = "rejected", "Rejected"
        CANCELLED = "cancelled", "Cancelled"

    OPEN = (Status.PENDING, Status.PARTIAL, Status.RESERVED)

    code = models.CharField(max_length=16, unique=True)
    hospital = models.ForeignKey(Hospital, on_delete=models.PROTECT, related_name="requests")
    requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    source_urgent = models.OneToOneField(
        UrgentRequest, null=True, blank=True, on_delete=models.PROTECT, related_name="hospital_request"
    )
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, db_index=True)
    component = models.CharField(max_length=10, choices=UrgentRequest.Component.choices)
    units = models.PositiveSmallIntegerField()
    urgency = models.CharField(max_length=10, choices=UrgentRequest.Urgency.choices)
    needed_by = models.DateTimeField(db_index=True)
    patient_ref = models.CharField(max_length=40)
    notes = models.TextField(blank=True, max_length=1000)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_index=True)
    handled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reject_reason = models.CharField(max_length=300, blank=True)
    issued_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["needed_by"]
        constraints = [
            models.CheckConstraint(condition=Q(units__gte=1, units__lte=10), name="hospital_request_units_1_to_10"),
            models.CheckConstraint(
                condition=~Q(status="rejected") | ~Q(reject_reason=""), name="hospital_request_reject_has_reason"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.blood_group} x{self.units} ({self.status})"

    @property
    def can_edit(self) -> bool:
        """Still waiting (nothing reserved) and not the mirror of a public urgent request."""
        return self.status == self.Status.PENDING and self.source_urgent_id is None
