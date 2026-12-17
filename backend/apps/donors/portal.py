"""Donor dashboard: what a donor may see and change about THEMSELVES (S-10…S-12; FR-10, FR-11).

Every function takes the donor resolved from `request.user`; nothing here can
return another donor's data, and no patient data is ever involved.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, time, timedelta

from django.db import transaction
from django.db.models import Max, QuerySet, Sum
from django.utils import timezone

from apps.accounts.models import User
from apps.core.compatibility import donor_groups_for_shortage
from apps.core.exceptions import NotFound, ValidationFailed
from apps.core.models import donation_interval_days
from apps.core.services import BaseService
from apps.inventory.selectors import blood_needs
from apps.places.selectors import PlaceRow, place_list

from .models import ConsentRecord, Donation, Donor

#: How many places S-10 suggests.
NEAREST_PLACES = 4
#: Longest pause a donor can choose (then alerts resume by themselves).
MAX_PAUSE_DAYS = 180


class AuditAction:
    PREFERENCES_UPDATED = "donor.preferences_updated"


def donor_of(user: User) -> Donor:
    """The donor profile of the logged-in user (IsDonor guarantees it exists)."""
    return user.donor_profile  # type: ignore[attr-defined]


def last_donation(donor: Donor) -> date | None:
    return donor.donations.aggregate(last=Max("donated_on"))["last"]


def eligibility(donor: Donor, today: date) -> dict[str, object]:
    """S-10: may the donor give blood today? Next date = last donation + the admin's interval
    for the donor's sex (FR-59: 90 days for men, 120 for women by default)."""
    last = last_donation(donor)
    next_date = last + timedelta(days=donation_interval_days(donor.sex)) if last else None
    eligible = next_date is None or next_date <= today
    return {
        "eligible": eligible,
        "last_donation": last,
        "next_eligible_date": next_date,
        "days_left": 0 if eligible or next_date is None else (next_date - today).days,
    }


def nearest_places(donor: Donor, today: date) -> list[PlaceRow]:
    """Verified places only (the centre and registered vans), the donor's governorate first.

    "Nearest" by governorate: we store no home address or location for donors.
    """
    rows = place_list(today=today)
    same = [r for r in rows if r.governorate == donor.governorate]
    others = [r for r in rows if r.governorate != donor.governorate and r.kind == "centre"]
    return (same + others)[:NEAREST_PLACES]


def group_alerts(donor: Donor) -> list[dict[str, object]]:
    """S-10 "your group is needed": low/critical groups this donor can give red cells to."""
    if not donor.blood_group:
        return []
    alerts = []
    for need in blood_needs():
        if donor.blood_group in donor_groups_for_shortage(need["blood_group"]):
            alerts.append({**need, "exact": need["blood_group"] == donor.blood_group})
    alerts.sort(key=lambda a: (not a["exact"], a["status"] != "critical"))
    return alerts


def donor_home(donor: Donor, today: date) -> dict[str, object]:
    totals = donor.donations.aggregate(volume=Sum("volume_ml"))
    return {
        "first_name": donor.user.first_name,
        "donor_code": donor.donor_code,
        "blood_group": donor.blood_group or None,
        **eligibility(donor, today),
        "donations_count": donor.donations.count(),
        "total_volume_ml": totals["volume"] or 0,
        "alerts": group_alerts(donor),
        "places": nearest_places(donor, today),
        "alerts_active": donor.consent_messages and (donor.paused_until is None or donor.paused_until < today),
    }


def own_donations(donor: Donor) -> QuerySet[Donation]:
    """S-11, newest first."""
    return donor.donations.order_by("-donated_on", "-pk")


def own_donation(donor: Donor, donation_id: int) -> Donation:
    """One of the donor's donations (certificate). Raises NotFound for anyone else's."""
    donation = own_donations(donor).filter(pk=donation_id).first()
    if donation is None:
        raise NotFound("Donation not found.")
    return donation


def place_names() -> dict[str, dict[str, str]]:
    """Map a stored place label (English or Arabic name) to both names, for bilingual screens.

    Staff save the place as text in their own language; donors may read it in
    the other one. Labels that match no registered place keep their own text.
    """
    from apps.places.models import Centre, UnitVisit

    names: dict[str, dict[str, str]] = {}
    for model in (UnitVisit, Centre):  # the centre wins if a name is ever shared
        for en, ar in model.objects.values_list("name_en", "name_ar").distinct():
            names[en] = names[ar] = {"en": en, "ar": ar}
    return names


def localized_place(label: str, names: dict[str, dict[str, str]]) -> dict[str, str]:
    return names.get(label, {"en": label, "ar": label})


def certificate_number(donation: Donation) -> str:
    """Stable, human-readable certificate number, e.g. "BB-2026-000123"."""
    return f"BB-{donation.donated_on.year}-{donation.pk:06d}"


@dataclass(frozen=True)
class Preferences:
    """S-12 input (every field optional: a PATCH)."""

    notify_whatsapp: bool | None = None
    notify_email: bool | None = None
    quiet_start: time | None = None
    quiet_end: time | None = None
    clear_quiet_hours: bool = False
    paused_until: date | None = None
    resume: bool = False
    consent_messages: bool | None = None


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class DonorPreferencesService(BaseService):
    """S-12: channels, quiet hours, pause or stop alerts. Consent changes are timestamped (FR-11)."""

    @transaction.atomic
    def update(self, donor: Donor, data: Preferences, *, today: date | None = None) -> Donor:
        """Apply the changes; append a ConsentRecord whenever consent or channels change.

        Raises:
            ValidationFailed: email chosen without an email address, half-set quiet
                hours, a pause in the past or too long.
        """
        today = today or timezone.localdate()
        donor = Donor.objects.select_for_update().select_related("user").get(pk=donor.pk)
        before = (donor.consent_messages, donor.notify_whatsapp, donor.notify_email)

        if data.notify_whatsapp is not None:
            donor.notify_whatsapp = data.notify_whatsapp
        if data.notify_email is not None:
            if data.notify_email and not donor.user.email:
                raise _field_error("notify_email", "Add an email address to your profile first.")
            donor.notify_email = data.notify_email

        if data.clear_quiet_hours:
            donor.quiet_start = donor.quiet_end = None
        elif data.quiet_start is not None or data.quiet_end is not None:
            if data.quiet_start is None or data.quiet_end is None:
                raise _field_error("quiet_end", "Choose both a start and an end time.")
            if data.quiet_start == data.quiet_end:
                raise _field_error("quiet_end", "The end time must differ from the start time.")
            donor.quiet_start, donor.quiet_end = data.quiet_start, data.quiet_end

        if data.resume:
            donor.paused_until = None
        elif data.paused_until is not None:
            if data.paused_until < today:
                raise _field_error("paused_until", "Choose today or a later day.")
            if data.paused_until > today + timedelta(days=MAX_PAUSE_DAYS):
                raise _field_error("paused_until", f"A pause can last up to {MAX_PAUSE_DAYS} days.")
            donor.paused_until = data.paused_until

        if data.consent_messages is not None and data.consent_messages != donor.consent_messages:
            donor.consent_messages = data.consent_messages
            donor.consent_updated_at = timezone.now()
        if donor.consent_messages and not (donor.notify_whatsapp or donor.notify_email):
            raise _field_error("notify_whatsapp", "Keep at least one channel on, or stop all alerts.")

        # The preferred channel used for messages follows the switches.
        donor.channel = Donor.Channel.WHATSAPP if donor.notify_whatsapp else Donor.Channel.EMAIL
        donor.save()

        after = (donor.consent_messages, donor.notify_whatsapp, donor.notify_email)
        if after != before:
            ConsentRecord.objects.create(
                donor=donor,
                consent_messages=donor.consent_messages,
                notify_whatsapp=donor.notify_whatsapp,
                notify_email=donor.notify_email,
                source=ConsentRecord.Source.DONOR,
            )
        self.audit(AuditAction.PREFERENCES_UPDATED, target=donor, consent=donor.consent_messages)
        return donor
