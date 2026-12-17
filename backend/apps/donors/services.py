"""Donor registration (S-03, S-31; FR-07, FR-10, FR-11) and recording donations (S-32; FR-20)."""

from __future__ import annotations

import logging
import secrets
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Any

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone

from apps.accounts.models import User
from apps.core import crypto
from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.models import donation_interval_days
from apps.core.services import BaseService
from apps.core.validators import (
    MAX_DONOR_AGE,
    MIN_DONOR_AGE,
    age_on,
    birth_date_from_national_id,
    is_egyptian_mobile,
    normalize_egyptian_mobile,
    to_latin_digits,
)
from apps.inventory.models import BloodUnit
from apps.inventory.services import InventoryService

from .models import ConsentRecord, Donation, Donor

logger = logging.getLogger(__name__)

class AuditAction:
    DONOR_REGISTERED = "donor.registered"
    DONATION_RECORDED = "donation.recorded"


@dataclass(frozen=True)
class Registration:
    """Validated sign-up input (see DonorRegistrationSerializer)."""

    full_name: str
    national_id: str
    phone: str
    email: str
    sex: str
    governorate: str
    blood_group: str | None
    channel: str
    consent_messages: bool
    #: Staff registrations (walk-in donors) may leave these empty: no login until the donor resets a password.
    username: str | None = None
    password: str | None = None


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class DonorRegistrationService(BaseService):
    """Creates the user account and the donor profile in one transaction."""

    CODE_ATTEMPTS = 5

    def register(self, data: Registration, *, by_staff: bool = False) -> Donor:
        """Register a new donor (public sign-up, or staff registering a walk-in donor).

        Raises:
            ValidationFailed: bad national ID/age, phone, missing email for email channel,
                missing consent, or weak password (field errors in details).
            Conflict: national ID already registered (`national_id_taken`, FR-07) or
                username taken (`username_taken`).
        """
        national_id = to_latin_digits(data.national_id).strip()
        birth = birth_date_from_national_id(national_id)
        if birth is None:
            raise _field_error("national_id", "Enter the 14-digit national ID exactly as printed.")
        if not MIN_DONOR_AGE <= age_on(birth) <= MAX_DONOR_AGE:
            raise _field_error("national_id", "Donors must be between 18 and 60 years old.")
        if not is_egyptian_mobile(data.phone):
            raise _field_error("phone", "Enter an Egyptian mobile number.")
        if data.channel == Donor.Channel.EMAIL and not data.email:
            raise _field_error("email", "An email address is needed to receive messages by email.")
        if not data.consent_messages and not by_staff:
            # Online sign-up exists to be contacted; at the desk a donor may decline messages.
            raise _field_error("consent_messages", "Consent is required to register as a donor.")
        if not by_staff and not (data.username and data.password):
            raise _field_error("username", "Choose a username and password.")

        id_hash = crypto.lookup_hash(national_id)
        if Donor.objects.filter(national_id_hash=id_hash).exists():
            raise Conflict(
                "A donor with this national ID is already registered.",
                code="national_id_taken",
                details={"fields": {"national_id": ["already registered"]}},
            )
        if data.username and User.objects.filter(username__iexact=data.username).exists():
            raise Conflict(
                "This username is taken.", code="username_taken", details={"fields": {"username": ["taken"]}}
            )

        first, _, last = data.full_name.strip().partition(" ")
        donor_code = self._unique_donor_code()
        user = User(
            username=data.username or donor_code.replace("-", "").lower(),
            email=data.email,
            first_name=first,
            last_name=last.strip(),
            phone=normalize_egyptian_mobile(data.phone),
            role=User.Role.DONOR,
        )
        if data.password:
            try:
                validate_password(data.password, user=user)
            except DjangoValidationError as exc:
                raise ValidationFailed(details={"fields": {"password": list(exc.messages)}}) from exc
            user.set_password(data.password)
        else:
            user.set_unusable_password()  # walk-in donor: can set one later via "forgot password"

        try:
            with transaction.atomic():
                user.save()
                donor = Donor.objects.create(
                    user=user,
                    donor_code=donor_code,
                    national_id_encrypted=crypto.encrypt(national_id),
                    national_id_hash=id_hash,
                    national_id_last4=national_id[-4:],
                    birth_date=birth,
                    sex=data.sex,
                    governorate=data.governorate,
                    blood_group=data.blood_group or "",
                    channel=data.channel,
                    notify_whatsapp=data.channel == Donor.Channel.WHATSAPP,
                    notify_email=data.channel == Donor.Channel.EMAIL,
                    consent_messages=data.consent_messages,
                    consent_updated_at=timezone.now() if data.consent_messages else None,
                    # Staff saw the ID card in person; online sign-ups wait for verification (S-53).
                    verified_at=timezone.now() if by_staff else None,
                    verified_by=self.actor if by_staff and self.actor and self.actor.is_authenticated else None,
                )
                # FR-11: the first consent record (what the donor agreed to at sign-up).
                ConsentRecord.objects.create(
                    donor=donor,
                    consent_messages=donor.consent_messages,
                    notify_whatsapp=donor.notify_whatsapp,
                    notify_email=donor.notify_email,
                    source=ConsentRecord.Source.STAFF if by_staff else ConsentRecord.Source.SIGNUP,
                )
        except IntegrityError as exc:  # two sign-ups with the same ID/username at the same moment
            raise Conflict("This national ID or username was just registered.", code="national_id_taken") from exc

        # No national ID, phone or email in the audit row: field names and the donor code only.
        actor = self.actor if by_staff else user
        BaseService(actor=actor).audit(
            AuditAction.DONOR_REGISTERED, target=donor, donor_code=donor.donor_code, by_staff=by_staff
        )
        if user.email:
            transaction.on_commit(lambda: send_welcome_email(donor))
        return donor

    def _unique_donor_code(self) -> str:
        """Random "D-12345" code (not sequential, so it reveals nothing about donor numbers)."""
        for _ in range(self.CODE_ATTEMPTS):
            code = f"D-{secrets.randbelow(90_000) + 10_000}"
            if not Donor.objects.filter(donor_code=code).exists():
                return code
        return f"D-{secrets.token_hex(4).upper()}"  # pragma: no cover - fallback after 5 collisions


_WELCOME = {
    "en": (
        "Welcome to the Blood Bank",
        "Hello {name},\n\nThank you for registering as a blood donor. Your donor code is {code}.\n"
        "Show it at the centre or an official van. We will only contact you when your blood type is needed.\n\n"
        "Your dashboard: {link}",
    ),
    "ar": (
        "مرحبًا بك في بنك الدم",
        "مرحبًا {name}،\n\nشكرًا لتسجيلك متبرعًا بالدم. كود المتبرع الخاص بك هو {code}.\n"
        "اعرضه في المركز أو في إحدى العربات الرسمية. لن نتواصل معك إلا عند الحاجة إلى فصيلتك.\n\n"
        "لوحتك: {link}",
    ),
}


def send_welcome_email(donor: Donor) -> None:
    """Welcome email with the donor code (sent after the sign-up is saved; never breaks the sign-up)."""
    from django.conf import settings
    from django.core.mail import send_mail

    user = donor.user
    lang = user.preferred_language if user.preferred_language in _WELCOME else "ar"
    subject, body = _WELCOME[lang]
    link = f"{settings.FRONTEND_URL}/{lang}/dashboard/donor"
    try:
        send_mail(subject, body.format(name=user.first_name, code=donor.donor_code, link=link), None, [user.email])
    except Exception:  # noqa: BLE001 - a mail outage must not undo a registration
        logger.exception("Welcome email could not be sent (donor %s).", donor.donor_code)


def registration_from(validated: dict[str, Any]) -> Registration:
    """Build the service input from serializer data."""
    return Registration(**validated)


DAYS_BETWEEN_DONATIONS = 90
MIN_VOLUME_ML = 250
MAX_VOLUME_ML = 500


def find_by_national_id(national_id: str) -> Donor | None:
    """Duplicate check at the desk (FR-07): look a donor up by national ID without storing or logging it."""
    return Donor.objects.filter(national_id_hash=crypto.lookup_hash(to_latin_digits(national_id).strip())).first()


@dataclass(frozen=True)
class RecordedDonation:
    donation: Donation
    unit: BloodUnit


class DonationService(BaseService):
    """S-32 / FR-20: record a donation and create its blood unit (in quarantine until the lab releases it)."""

    @transaction.atomic
    def record(
        self,
        donor: Donor,
        *,
        donated_on: date,
        place_label: str,
        volume_ml: int,
        health_check_confirmed: bool,
        blood_group: str | None = None,
        component: str = "whole",
    ) -> RecordedDonation:
        """Record one donation.

        Raises:
            ValidationFailed: health check not confirmed, date in the future, volume out of range,
                blood group unknown for a first-time donor.
            Conflict: donated in the last 90 days (`donated_recently`), or the group differs
                from the donor's recorded group (`blood_group_mismatch`).
        """
        today = timezone.localdate()
        if not health_check_confirmed:
            raise _field_error("health_check_confirmed", "Confirm the pre-donation health check.")
        if donated_on > today:
            raise _field_error("donated_on", "The date cannot be in the future.")
        if not MIN_VOLUME_ML <= volume_ml <= MAX_VOLUME_ML:
            raise _field_error("volume_ml", f"Between {MIN_VOLUME_ML} and {MAX_VOLUME_ML} ml.")
        donor = Donor.objects.select_for_update().get(pk=donor.pk)
        last = donor.donations.aggregate(last=Max("donated_on"))["last"]
        interval = donation_interval_days(donor.sex)  # FR-59
        if last and donated_on < last + timedelta(days=interval):
            next_date = last + timedelta(days=interval)
            raise Conflict(
                f"This donor gave blood on {last}; next possible date is {next_date}.",
                code="donated_recently",
                details={"last_donation": last.isoformat(), "next_eligible_date": next_date.isoformat()},
            )
        if donor.blood_group and blood_group and blood_group != donor.blood_group:
            raise Conflict(
                f"The donor's recorded group is {donor.blood_group}. Ask the lab to confirm before changing it.",
                code="blood_group_mismatch",
            )
        group = donor.blood_group or blood_group
        if not group:
            raise _field_error("blood_group", "Enter the blood group for a first-time donor.")
        if not donor.blood_group:
            donor.blood_group = group
            donor.save(update_fields=["blood_group", "updated_at"])
        donation = Donation.objects.create(
            donor=donor,
            donated_on=donated_on,
            place_label=place_label.strip(),
            volume_ml=volume_ml,
            recorded_by=self.actor,
        )
        unit = InventoryService(actor=self.actor).create_for_donation(donation, blood_group=group, component=component)
        self.audit(AuditAction.DONATION_RECORDED, target=donation, donor_code=donor.donor_code, unit=unit.unit_number)
        return RecordedDonation(donation=donation, unit=unit)
