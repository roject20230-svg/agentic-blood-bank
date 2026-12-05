"""Donor registration (S-03; FR-07, FR-10, FR-11)."""
from __future__ import annotations

import secrets
from dataclasses import dataclass
from typing import Any

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.core import crypto
from apps.core.exceptions import Conflict, ValidationFailed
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

from .models import Donor


class AuditAction:
    DONOR_REGISTERED = "donor.registered"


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
    username: str
    password: str


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class DonorRegistrationService(BaseService):
    """Creates the user account and the donor profile in one transaction."""

    CODE_ATTEMPTS = 5

    def register(self, data: Registration) -> Donor:
        """Register a new donor.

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
        if not data.consent_messages:
            raise _field_error("consent_messages", "Consent is required to register as a donor.")

        id_hash = crypto.lookup_hash(national_id)
        if Donor.objects.filter(national_id_hash=id_hash).exists():
            raise Conflict("A donor with this national ID is already registered.", code="national_id_taken",
                           details={"fields": {"national_id": ["already registered"]}})
        if User.objects.filter(username__iexact=data.username).exists():
            raise Conflict("This username is taken.", code="username_taken",
                           details={"fields": {"username": ["taken"]}})

        first, _, last = data.full_name.strip().partition(" ")
        user = User(username=data.username, email=data.email, first_name=first, last_name=last.strip(),
                    phone=normalize_egyptian_mobile(data.phone), role=User.Role.DONOR)
        try:
            validate_password(data.password, user=user)
        except DjangoValidationError as exc:
            raise ValidationFailed(details={"fields": {"password": list(exc.messages)}}) from exc
        user.set_password(data.password)

        try:
            with transaction.atomic():
                user.save()
                donor = Donor.objects.create(
                    user=user,
                    donor_code=self._unique_donor_code(),
                    national_id_encrypted=crypto.encrypt(national_id),
                    national_id_hash=id_hash,
                    national_id_last4=national_id[-4:],
                    birth_date=birth,
                    sex=data.sex,
                    governorate=data.governorate,
                    blood_group=data.blood_group or "",
                    channel=data.channel,
                    consent_messages=True,
                    consent_updated_at=timezone.now(),
                )
        except IntegrityError as exc:  # two sign-ups with the same ID/username at the same moment
            raise Conflict("This national ID or username was just registered.", code="national_id_taken") from exc

        # No national ID, phone or email in the audit row: field names and the donor code only.
        BaseService(actor=user).audit(AuditAction.DONOR_REGISTERED, target=donor, donor_code=donor.donor_code)
        return donor

    def _unique_donor_code(self) -> str:
        """Random "D-12345" code (not sequential, so it reveals nothing about donor numbers)."""
        for _ in range(self.CODE_ATTEMPTS):
            code = f"D-{secrets.randbelow(90_000) + 10_000}"
            if not Donor.objects.filter(donor_code=code).exists():
                return code
        return f"D-{secrets.token_hex(4).upper()}"  # pragma: no cover - fallback after 5 collisions


def registration_from(validated: dict[str, Any]) -> Registration:
    """Build the service input from serializer data."""
    return Registration(**validated)
