"""Tests for `manage.py seed` (idempotent, synthetic) and GET /api/stats/public/."""
from __future__ import annotations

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
    assert Donor.objects.count() == 20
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
    assert body["mobile_units"] == 10
    assert body["hospitals"] == 6
    assert set(body) == {"donors", "units_this_year", "mobile_units", "hospitals"}
