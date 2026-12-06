"""Blood units: every bag from collection to issue (FR-20…FR-23).

A unit is created by "record donation" in QUARANTINE, released to AVAILABLE by
the lab after screening, RESERVED for a hospital request, then ISSUED. It may
be DISCARDED (with a reason) or EXPIRED (daily job) at any point before issue.
Stock levels shown anywhere are counts of AVAILABLE units: never typed by hand.
"""

from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.models import TimeStampedModel
from apps.core.reference import BloodGroup


class Component(models.TextChoices):
    WHOLE = "whole", "Whole blood"
    RBC = "rbc", "Red cells"
    PLATELETS = "platelets", "Platelets"
    PLASMA = "plasma", "Plasma"


#: Days a unit stays usable after collection (typical storage limits).
SHELF_LIFE_DAYS: dict[str, int] = {
    Component.WHOLE: 35,
    Component.RBC: 42,
    Component.PLATELETS: 5,
    Component.PLASMA: 365,
}


class BloodUnit(TimeStampedModel):
    """One bag of blood or blood component."""

    class Status(models.TextChoices):
        QUARANTINE = "quarantine", "Awaiting screening"
        AVAILABLE = "available", "Available"
        RESERVED = "reserved", "Reserved"
        ISSUED = "issued", "Issued"
        DISCARDED = "discarded", "Discarded"
        EXPIRED = "expired", "Expired"

    #: States from which a unit can still be used.
    USABLE = (Status.QUARANTINE, Status.AVAILABLE, Status.RESERVED)

    unit_number = models.CharField(max_length=16, unique=True)
    donation = models.OneToOneField(
        "donors.Donation", null=True, blank=True, on_delete=models.PROTECT, related_name="unit"
    )
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, db_index=True)
    component = models.CharField(max_length=10, choices=Component.choices, default=Component.WHOLE)
    volume_ml = models.PositiveSmallIntegerField(default=450)
    collected_on = models.DateField()
    expires_on = models.DateField(db_index=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.QUARANTINE, db_index=True)
    reserved_for = models.ForeignKey(
        "blood_requests.HospitalRequest", null=True, blank=True, on_delete=models.PROTECT, related_name="reserved_units"
    )
    issued_at = models.DateTimeField(null=True, blank=True)
    discard_reason = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["expires_on", "unit_number"]
        indexes = [models.Index(fields=["status", "blood_group", "component", "expires_on"])]
        constraints = [
            models.CheckConstraint(
                condition=Q(expires_on__gte=models.F("collected_on")), name="unit_expires_after_collection"
            ),
            # Reserved/issued units always point at their request; others never do.
            models.CheckConstraint(
                condition=(Q(status__in=["reserved", "issued"]) & Q(reserved_for__isnull=False))
                | (~Q(status__in=["reserved", "issued"]) & Q(reserved_for__isnull=True)),
                name="unit_reservation_matches_status",
            ),
            models.CheckConstraint(
                condition=~Q(status="discarded") | ~Q(discard_reason=""), name="unit_discard_has_reason"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.unit_number} {self.blood_group} {self.component} ({self.status})"
