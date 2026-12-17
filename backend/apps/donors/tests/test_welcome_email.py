"""New donors with an email get a welcome email with their donor code."""

from __future__ import annotations

import pytest
from django.core import mail

from apps.donors.services import DonorRegistrationService, Registration

pytestmark = pytest.mark.django_db(transaction=True)


def test_welcome_email_has_the_donor_code(settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    donor = DonorRegistrationService().register(
        Registration(
            full_name="Mona Adel", national_id="29901011234567", phone="01012345678", email="mona@example.org",
            sex="female", governorate="cairo", blood_group="O-", channel="email", consent_messages=True,
            username="mona1", password="Str0ng-test-pass!",
        )
    )
    assert len(mail.outbox) == 1 and donor.donor_code in mail.outbox[0].body
