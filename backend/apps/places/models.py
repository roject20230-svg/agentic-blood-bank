"""Where people can donate: the centre, the official mobile units, their visits (S-06),
and public reports about unregistered vans (S-07; FR-41–44).

Invariants live in the database (CHECK / UNIQUE constraints), not only in forms.
"""
from __future__ import annotations

from datetime import date

from django.conf import settings
from django.core.validators import RegexValidator
from django.db import models
from django.db.models import F, Q

from apps.core.models import TimeStampedModel
from apps.core.reference import GOVERNORATES

VAN_CODE_PATTERN = r"^BB-MU-\d{3}$"
van_code_validator = RegexValidator(VAN_CODE_PATTERN, "Use the format BB-MU-123.")


class LocatedPlace(TimeStampedModel):
    """Abstract: a bilingual name and address, a governorate, map coordinates and opening hours."""

    name_en = models.CharField(max_length=120)
    name_ar = models.CharField(max_length=120)
    address_en = models.CharField(max_length=200)
    address_ar = models.CharField(max_length=200)
    governorate = models.CharField(max_length=30, choices=GOVERNORATES)
    latitude = models.DecimalField(max_digits=9, decimal_places=6)
    longitude = models.DecimalField(max_digits=9, decimal_places=6)
    opens = models.TimeField()
    closes = models.TimeField()

    class Meta:
        abstract = True


class CoordsPrecision(models.TextChoices):
    """How exact a place's map pin is (shown so nobody mistakes a city-level pin for a door)."""

    EXACT = "exact", "Exact"
    GEOCODED = "geocoded", "Geocoded (OpenStreetMap)"
    APPROXIMATE = "approximate_city", "Approximate (city)"


class Centre(LocatedPlace):
    """A fixed blood donation centre, open every day between `opens` and `closes` (when known).

    - main_centre: this project's blood bank (synthetic demo data, `is_demo=True`);
    - regional_centre: a real National Blood Transfusion Services centre (MoHP);
    - red_crescent: a real Egyptian Red Crescent blood bank.
    Real centres come from apps/places/data/blood_centres_egypt.json, with their source link.
    """

    class Type(models.TextChoices):
        MAIN_CENTRE = "main_centre", "Main blood bank centre"
        REGIONAL_CENTRE = "regional_centre", "National Blood Transfusion Services centre"
        RED_CRESCENT = "red_crescent", "Egyptian Red Crescent blood bank"

    type = models.CharField(max_length=20, choices=Type.choices, default=Type.MAIN_CENTRE, db_index=True)
    #: Stable id from the data file (e.g. "NBTS-01"); empty for the main centre.
    external_id = models.CharField(max_length=20, blank=True)
    address_en = models.CharField(max_length=200, blank=True)
    address_ar = models.CharField(max_length=200, blank=True)
    #: Unknown for most real centres: the site then says "Call to confirm the hours".
    opens = models.TimeField(null=True, blank=True)
    closes = models.TimeField(null=True, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    source_url = models.URLField(blank=True)
    is_demo = models.BooleanField(default=False)
    coords_precision = models.CharField(max_length=20, choices=CoordsPrecision.choices, default=CoordsPrecision.EXACT)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(opens__isnull=True, closes__isnull=True) | Q(opens__lt=F("closes")),
                name="centre_opens_before_closes",
            ),
            models.UniqueConstraint(
                fields=["external_id"], condition=~Q(external_id=""), name="centre_external_id_unique"
            ),
        ]

    def __str__(self) -> str:
        return self.name_en


class CentreStock(TimeStampedModel):
    """Stock level of one blood group at one centre. DEMO ONLY (`is_demo`): the real centres'
    stock is not public; these levels exist so the map can show what a "needed here" hint looks like."""

    class Level(models.TextChoices):
        OK = "ok", "Enough"
        LOW = "low", "Low"
        CRITICAL = "critical", "Critical"

    centre = models.ForeignKey(Centre, on_delete=models.CASCADE, related_name="stock_levels")
    blood_group = models.CharField(max_length=3)
    level = models.CharField(max_length=8, choices=Level.choices)
    is_demo = models.BooleanField(default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["centre", "blood_group"], name="centre_stock_one_per_group")]


class MobileUnit(TimeStampedModel):
    """An official blood-collection van. Only active units with a valid registration verify as official (FR-41)."""

    code = models.CharField(max_length=12, unique=True, validators=[van_code_validator])
    plate = models.CharField(max_length=20)
    team_leader_en = models.CharField(max_length=80)
    team_leader_ar = models.CharField(max_length=80)
    registration_valid_until = models.DateField()
    is_active = models.BooleanField(default=True)
    #: Synthetic demo van (all vans in this project are): shown with a "Demo data" badge everywhere.
    is_demo = models.BooleanField(default=False)
    #: Where the van usually works (filters on S-06); empty = several governorates.
    governorate = models.CharField(max_length=30, choices=GOVERNORATES, blank=True)

    class Meta:
        ordering = ["code"]
        constraints = [
            models.CheckConstraint(condition=Q(code__regex=VAN_CODE_PATTERN), name="mobile_unit_code_format"),
        ]

    def __str__(self) -> str:
        return self.code

    def is_registered_on(self, day: date) -> bool:
        """True when the unit is active and its registration has not expired on `day`."""
        return self.is_active and self.registration_valid_until >= day


class UnitVisit(LocatedPlace):
    """A mobile unit parked at a site on one day (shown on S-06 and used by van verification)."""

    unit = models.ForeignKey(MobileUnit, on_delete=models.PROTECT, related_name="visits")
    date = models.DateField(db_index=True)

    class Meta:
        ordering = ["date", "opens"]
        constraints = [
            models.CheckConstraint(condition=Q(opens__lt=F("closes")), name="visit_opens_before_closes"),
            # A van cannot be in two places on the same day.
            models.UniqueConstraint(fields=["unit", "date"], name="one_visit_per_unit_per_day"),
        ]

    def __str__(self) -> str:
        return f"{self.unit.code} @ {self.name_en} on {self.date}"


class VanReport(TimeStampedModel):
    """A member of the public reporting a van that did not verify (FR-43), reviewed by staff (FR-44)."""

    class Status(models.TextChoices):
        NEW = "new", "New"
        REVIEWED = "reviewed", "Reviewed, action taken"
        DISMISSED = "dismissed", "Dismissed"

    reference = models.CharField(max_length=12, unique=True)
    reported_code = models.CharField(max_length=40, blank=True, help_text="What the person typed or scanned.")
    location = models.CharField(max_length=200)
    details = models.TextField(max_length=2000)
    phone = models.CharField(max_length=20, blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    staff_note = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.reference} ({self.status})"
