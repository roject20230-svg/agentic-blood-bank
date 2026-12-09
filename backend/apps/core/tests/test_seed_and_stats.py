"""Tests for `manage.py seed` (idempotent, synthetic) and GET /api/stats/public/."""
from __future__ import annotations

import json

import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import User
from apps.donors.models import Donor

pytestmark = pytest.mark.django_db


def test_seed_is_idempotent_and_creates_demo_data(settings):
    settings.DEBUG = True
    call_command("seed", donors=20, verbosity=0)
    call_command("seed", donors=20, verbosity=0)
    # 20 synthetic donors + the demo "donor" login's profile (S-10…S-12) + 3 sign-ups to verify (S-53).
    assert Donor.objects.count() == 24
    assert Donor.objects.filter(verified_at__isnull=True).count() == 3
    assert Donor.objects.filter(user__username="donor").exists()
    assert User.objects.filter(username="staff", role=User.Role.STAFF).exists()


def test_seed_skips_demo_logins_in_production(settings):
    settings.DEBUG = False
    call_command("seed", donors=0, verbosity=0)
    assert not User.objects.filter(username="admin").exists()


def test_seeded_national_ids_are_never_stored_in_clear():
    call_command("seed", donors=5, verbosity=0)
    for donor in Donor.objects.all():
        assert len(donor.national_id_hash) == 64
        assert donor.national_id_last4 not in donor.national_id_encrypted


def test_public_stats(api_client):
    call_command("seed", donors=5, verbosity=0)
    body = api_client.get(reverse("public-stats")).json()
    assert body["donors"] == 5
    # The seed's 10 vans plus the demo vans of all 27 governorates (places data migration).
    from apps.places.models import MobileUnit

    assert body["mobile_units"] == MobileUnit.objects.filter(is_active=True).count() > 27
    assert body["hospitals"] == 6
    assert set(body) == {"donors", "units_this_year", "mobile_units", "hospitals"}


def test_seed_sets_demo_passwords_from_private_file(settings, tmp_path, capsys):
    settings.DEBUG = False
    secret = "Strong-Random-Pass-9f3k2"  # noqa: S105 - test value
    path = tmp_path / "pw.json"
    path.write_text(json.dumps({"staff": secret}), encoding="utf-8")
    call_command("seed", donors=0, demo_users=True, passwords_file=str(path))
    assert User.objects.get(username="staff").check_password(secret)
    assert secret not in capsys.readouterr().out
