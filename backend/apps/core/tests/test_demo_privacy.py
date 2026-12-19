"""The public demo holds only synthetic data: real names, e-mails and phones are replaced (CLAUDE.md)."""
from __future__ import annotations

from datetime import date

import pytest
from django.core.management import CommandError, call_command
from django.utils import timezone

from apps.accounts.models import User
from apps.blood_requests.models import HospitalRequest, UrgentRequest
from apps.core.demo_privacy import anonymise
from apps.core.models import AccessRequest, CentreSettings
from apps.donors.models import Donor

pytestmark = pytest.mark.django_db

NOTHING = {"users": 0, "urgent": 0, "access": 0, "junk": 0, "settings": 0}


def run() -> dict:
    return anonymise(User, Donor, UrgentRequest, HospitalRequest, AccessRequest, CentreSettings)


def make_donor(user: User, code: str, sex: str) -> Donor:
    return Donor.objects.create(
        user=user,
        donor_code=code,
        national_id_encrypted="x",
        national_id_hash=code,
        national_id_last4="0000",
        birth_date=date(1990, 1, 1),
        sex=sex,
        governorate="cairo",
        consent_messages=True,
        consent_updated_at=timezone.now(),
    )


def test_real_people_become_synthetic_but_can_still_log_in():
    u = User.objects.create_user(
        "ahmedawk", "someone@gmail.com", "pw-12345678", first_name="Real", last_name="Name", phone="01234567890"
    )
    donor = make_donor(u, "D-73316", "male")
    counts = run()
    u.refresh_from_db()
    assert counts["users"] == 1
    assert u.email == "ahmedawk@example.com"
    assert (u.first_name, u.last_name) != ("Real", "Name")
    assert u.phone.startswith("0100000")
    assert u.username == "ahmedawk" and u.check_password("pw-12345678")
    assert Donor.objects.get(pk=donor.pk).donor_code == "D-73316"  # history links are kept


def test_women_get_a_female_synthetic_name():
    u = User.objects.create_user("realwoman", "", "x", first_name="Real", last_name="Name", phone="01111111111")
    make_donor(u, "D-81433", "female")
    run()
    u.refresh_from_db()
    from apps.core.demo_privacy import FIRST_F

    assert u.first_name in FIRST_F


def test_demo_and_seeded_accounts_are_left_alone():
    demo = User.objects.create_user("admin", "", "x", first_name="Admin", is_demo_account=True)
    seeded = User.objects.create_user("donor0001", "", "x", first_name="Laila", phone="01012345678")
    synth = User.objects.create_user("hospital2", "hospital2@example.com", "x", first_name="Nour")
    assert run()["users"] == 0
    for u, name in ((demo, "Admin"), (seeded, "Laila"), (synth, "Nour")):
        u.refresh_from_db()
        assert u.first_name == name
    seeded.refresh_from_db()
    assert seeded.phone == "01012345678"


def test_empty_centre_contact_gets_demo_values_and_is_idempotent():
    s = CentreSettings.load()
    s.contact_phone, s.contact_email = "", ""
    s.save()
    User.objects.create_user("realperson", "a@gmail.com", "x", first_name="Real")
    assert run()["settings"] == 1
    s.refresh_from_db()
    assert s.contact_phone == "0200000100" and s.contact_email == "centre@example.com"
    assert run() == NOTHING


def test_command_refuses_without_demo_mode(settings):
    settings.DEMO_MODE = False
    with pytest.raises(CommandError):
        call_command("anonymise_demo")


def test_command_runs_in_demo_mode(settings):
    settings.DEMO_MODE = True
    u = User.objects.create_user("ahmed", "ahmed@gmail.com", "x", first_name="Ahmed", last_name="Real")
    call_command("anonymise_demo")
    u.refresh_from_db()
    assert u.email == "ahmed@example.com"


def test_repair_gives_women_back_a_female_name_and_leaves_others():
    from apps.core.demo_privacy import FIRST_F, _name_from_0009, repair_names_from_0009

    woman = User.objects.create_user("donor0007", "", "x")
    woman.first_name, woman.last_name = _name_from_0009(woman.pk)
    woman.save()
    make_donor(woman, "D-50007", "female")
    edited = User.objects.create_user("donor0008", "", "x", first_name="Laila", last_name="Fouad")
    assert repair_names_from_0009(User, Donor) == 1
    woman.refresh_from_db()
    edited.refresh_from_db()
    assert woman.first_name in FIRST_F
    assert (edited.first_name, edited.last_name) == ("Laila", "Fouad")
    assert repair_names_from_0009(User, Donor) == 0
