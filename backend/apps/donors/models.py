"""Donors and their donations (FR-07 one donor per national ID, FR-10 channel, FR-11 consent).

The national ID is never stored in clear text: `national_id_encrypted` holds the
ciphertext, `national_id_hash` (keyed HMAC) enforces uniqueness, and only the
last 4 digits are kept readable for staff screens.
"""
from __future__ import annotations

from django.conf import settings
from django.db import models
from django.db.models import Q

from apps.core.models import TimeStampedModel
from apps.core.reference import GOVERNORATES, BloodGroup


class Donor(TimeStampedModel):
    """The donor profile attached to a user account with role "donor"."""

    class Channel(models.TextChoices):
        """How the donor wants to be contacted (FR-10)."""

        WHATSAPP = "whatsapp", "WhatsApp"
        EMAIL = "email", "Email"

    class Sex(models.TextChoices):
        MALE = "male", "Male"
        FEMALE = "female", "Female"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="donor_profile")
    donor_code = models.CharField(max_length=12, unique=True)
    national_id_encrypted = models.TextField()
    national_id_hash = models.CharField(max_length=64, unique=True)  # FR-07
    national_id_last4 = models.CharField(max_length=4)
    birth_date = models.DateField()
    sex = models.CharField(max_length=6, choices=Sex.choices)
    governorate = models.CharField(max_length=30, choices=GOVERNORATES, db_index=True)
    #: Optional approximate home location (FR-47), set by the donor with "use my location"
    #: (rounded to ~1 km). Without it, the centre of the donor's governorate is used.
    latitude = models.DecimalField(max_digits=8, decimal_places=3, null=True, blank=True)
    longitude = models.DecimalField(max_digits=8, decimal_places=3, null=True, blank=True)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, blank=True, db_index=True)
    channel = models.CharField(max_length=10, choices=Channel.choices, default=Channel.WHATSAPP)
    consent_messages = models.BooleanField(default=False)
    consent_updated_at = models.DateTimeField(null=True, blank=True)
    # S-12 channels & alert preferences (FR-10, FR-11). `channel` stays the preferred one.
    notify_whatsapp = models.BooleanField(default=True)
    notify_email = models.BooleanField(default=False)
    #: No message is sent between these local times (both set, or both empty).
    quiet_start = models.TimeField(null=True, blank=True)
    quiet_end = models.TimeField(null=True, blank=True)
    #: Alerts paused until this day (inclusive); empty = not paused.
    paused_until = models.DateField(null=True, blank=True)
    #: FR-11: the "you may donate again" date we already sent a reminder for (one per date).
    reminded_for = models.DateField(null=True, blank=True)
    #: FR-57: the donor asked to delete their account and data (an admin completes it, because
    #: donation records must be kept for blood traceability; personal details are then erased).
    deletion_requested_at = models.DateTimeField(null=True, blank=True)
    #: S-53: staff-registered donors are verified at once; online sign-ups wait for an admin
    #: (or staff) to check their ID. Only verified donors are ever proposed for outreach.
    verified_at = models.DateTimeField(null=True, blank=True)
    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            # Consent must always have a timestamp, so we can prove when it was given (FR-11).
            models.CheckConstraint(
                condition=Q(consent_messages=False) | Q(consent_updated_at__isnull=False),
                name="donor_consent_has_timestamp",
            ),
            models.CheckConstraint(
                condition=Q(quiet_start__isnull=True, quiet_end__isnull=True)
                | Q(quiet_start__isnull=False, quiet_end__isnull=False),
                name="donor_quiet_hours_both_or_none",
            ),
        ]

    def __str__(self) -> str:
        return self.donor_code

    @property
    def masked_national_id(self) -> str:
        """What staff may see: "••••••••••1234"."""
        return f"{'•' * 10}{self.national_id_last4}"


class Donation(TimeStampedModel):
    """One whole-blood donation by a donor (history, next eligible date, public stats)."""

    donor = models.ForeignKey(Donor, on_delete=models.PROTECT, related_name="donations")
    donated_on = models.DateField(db_index=True)
    place_label = models.CharField(max_length=120)
    volume_ml = models.PositiveSmallIntegerField(default=450)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["-donated_on"]

    def __str__(self) -> str:
        return f"{self.donor.donor_code} on {self.donated_on}"


class ConsentRecord(models.Model):
    """Append-only history of a donor's messaging consent and channels (FR-11).

    One row each time consent or channels change, with the time and who changed
    it, so we can always prove what the donor agreed to and when.
    """

    class Source(models.TextChoices):
        SIGNUP = "signup", "Sign-up form"
        DONOR = "donor", "Donor dashboard"
        STAFF = "staff", "Blood bank staff"

    donor = models.ForeignKey(Donor, on_delete=models.CASCADE, related_name="consent_records")
    consent_messages = models.BooleanField()
    notify_whatsapp = models.BooleanField()
    notify_email = models.BooleanField()
    source = models.CharField(max_length=10, choices=Source.choices)
    recorded_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-recorded_at", "-pk"]

    def __str__(self) -> str:
        return f"{self.donor_id} consent={self.consent_messages} at {self.recorded_at:%Y-%m-%d %H:%M}"


class Appointment(TimeStampedModel):
    """FR-49: a donor books a time to donate at a centre (one active booking per donor)."""

    class Slot(models.TextChoices):
        MORNING = "morning", "09:00–12:00"
        AFTERNOON = "afternoon", "12:00–15:00"
        EVENING = "evening", "15:00–18:00"

    class Status(models.TextChoices):
        BOOKED = "booked", "Booked"
        CANCELLED = "cancelled", "Cancelled"
        ATTENDED = "attended", "Attended"
        MISSED = "missed", "Missed"

    #: Each slot takes at most this many donors per centre (keeps the waiting room calm).
    SLOT_CAPACITY = 20

    donor = models.ForeignKey(Donor, on_delete=models.CASCADE, related_name="appointments")
    centre = models.ForeignKey("places.Centre", on_delete=models.PROTECT, related_name="appointments")
    day = models.DateField(db_index=True)
    slot = models.CharField(max_length=10, choices=Slot.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.BOOKED, db_index=True)
    code = models.CharField(max_length=12, unique=True)

    class Meta:
        ordering = ["day", "slot"]
        constraints = [
            models.UniqueConstraint(
                fields=["donor"], condition=Q(status="booked"), name="one_active_booking_per_donor"
            )
        ]

    def __str__(self) -> str:
        return f"{self.code} {self.day} {self.slot}"
