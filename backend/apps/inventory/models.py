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
        #: Set aside by the live demo (S-61) and returned to AVAILABLE when it ends.
        HELD = "held", "Held aside (live demo)"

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


class ScreeningResult(TimeStampedModel):
    """Lab screening of one unit (S-41; FR-24). Written once; the unit is then released or discarded.

    A unit may only PASS when every marker is negative; a DISCARD always has a reason.
    """

    class Marker(models.TextChoices):
        NEGATIVE = "negative", "Negative"
        REACTIVE = "reactive", "Reactive"

    class Decision(models.TextChoices):
        PASS = "pass", "Pass"
        DISCARD = "discard", "Discard"

    #: The infection markers tested on every unit.
    MARKERS = ("hiv", "hbv", "hcv", "syphilis", "malaria")

    unit = models.OneToOneField(BloodUnit, on_delete=models.PROTECT, related_name="screening")
    hiv = models.CharField(max_length=8, choices=Marker.choices)
    hbv = models.CharField(max_length=8, choices=Marker.choices)
    hcv = models.CharField(max_length=8, choices=Marker.choices)
    syphilis = models.CharField(max_length=8, choices=Marker.choices)
    malaria = models.CharField(max_length=8, choices=Marker.choices)
    confirmed_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    decision = models.CharField(max_length=8, choices=Decision.choices)
    discard_reason = models.CharField(max_length=200, blank=True)
    recorded_by = models.ForeignKey(
        "accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="screenings"
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.CheckConstraint(
                condition=~Q(decision="pass")
                | Q(hiv="negative", hbv="negative", hcv="negative", syphilis="negative", malaria="negative"),
                name="screening_pass_needs_all_negative",
            ),
            models.CheckConstraint(
                condition=~Q(decision="discard") | ~Q(discard_reason=""), name="screening_discard_has_reason"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.unit.unit_number}: {self.decision}"

    @property
    def reactive_markers(self) -> list[str]:
        return [m for m in self.MARKERS if getattr(self, m) == self.Marker.REACTIVE]


class StockThreshold(models.Model):
    """S-54: safe-stock levels per group. Below `critical_below` available units the group is
    critical, below `low_below` it is low. A group without a row uses the defaults in thresholds.py."""

    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, unique=True)
    critical_below = models.PositiveSmallIntegerField()
    low_below = models.PositiveSmallIntegerField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["blood_group"]
        constraints = [
            models.CheckConstraint(
                condition=Q(low_below__gt=models.F("critical_below")), name="threshold_low_above_critical"
            )
        ]

    def __str__(self) -> str:
        return f"{self.blood_group}: <{self.critical_below} critical, <{self.low_below} low"
