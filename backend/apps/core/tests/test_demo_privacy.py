"""The public demo holds only synthetic data: real names, e-mails and phones are replaced."""
from __future__ import annotations

import pytest

from apps.accounts.models import User
from apps.blood_requests.models import HospitalRequest, UrgentRequest
from apps.core.demo_privacy import anonymise
from apps.core.models import AccessRequest, CentreSettings

pytestmark = pytest.mark.django_db


def run() -> dict:
    return anonymise(User, UrgentRequest, HospitalRequest, AccessRequest, CentreSettings)


def test_real_people_become_synthetic_but_can_still_log_in():
    u = User.objects.create_user(
        "realperson", "someone@gmail.com", "pw-12345678", first_name="Real", last_name="Name", phone="01234567890"
    )
    counts = run()
    u.refresh_from_db()
    assert counts["users"] == 1
    assert u.email == "realperson@example.com"
    assert (u.first_name, u.last_name) != ("Real", "Name")
    assert u.phone.startswith("0100000")
    assert u.username == "realperson" and u.check_password("pw-12345678")


def test_demo_and_synthetic_accounts_are_left_alone():
    demo = User.objects.create_user("admin", "", "x", first_name="Admin", is_demo_account=True)
    synth = User.objects.create_user("donor0001", "donor0001@example.com", "x", first_name="Laila")
    run()
    demo.refresh_from_db()
    synth.refresh_from_db()
    assert demo.first_name == "Admin" and synth.first_name == "Laila"


def test_empty_centre_contact_gets_demo_values_and_is_idempotent():
    s = CentreSettings.load()
    s.contact_phone, s.contact_email = "", ""
    s.save()
    assert run()["settings"] == 1
    s.refresh_from_db()
    assert s.contact_phone == "0200000100" and s.contact_email == "centre@example.com"
    assert run() == {"users": 0, "urgent": 0, "access": 0, "junk": 0, "settings": 0}
