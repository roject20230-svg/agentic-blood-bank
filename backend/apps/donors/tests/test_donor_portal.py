"""Donor dashboard (S-10…S-12; FR-10, FR-11): own data only, consent with timestamps."""

from __future__ import annotations

from datetime import date, time, timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from apps.donors.models import ConsentRecord, Donation
from apps.notifications.services import eligible_donors_for

pytestmark = pytest.mark.django_db


@pytest.fixture
def donor_client(api_client, make_donor):
    """A logged-in donor (O-, consenting, last gave 30 days ago)."""

    def _make(**kwargs):
        donor = make_donor(**kwargs)
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(donor.user).access_token}")
        return api_client, donor

    return _make


@pytest.mark.parametrize("name", ["donor-home", "donor-donations", "donor-preferences"])
@pytest.mark.parametrize("role", ["staff", "lab", "requester", "admin"])
def test_other_roles_are_refused(auth_client, role, name):
    client, _ = auth_client(role=role)
    assert client.get(reverse(name)).status_code == 403


def test_donor_account_without_profile_is_refused(auth_client):
    client, _ = auth_client(role="donor")
    assert client.get(reverse("donor-home")).status_code == 403


def test_home_shows_next_eligible_date_90_days_after_last_donation(donor_client):
    last = timezone.localdate() - timedelta(days=30)
    client, _ = donor_client(last_donation=last)
    body = client.get(reverse("donor-home")).json()
    assert body["eligible"] is False
    assert body["next_eligible_date"] == (last + timedelta(days=90)).isoformat()
    assert body["days_left"] == 60
    assert body["donations_count"] == 1


def test_home_eligible_when_never_donated_and_lists_verified_places(donor_client, make_blood_unit):
    from django.core.management import call_command

    call_command("seed", donors=0, verbosity=0)
    client, donor = donor_client(governorate="giza")
    body = client.get(reverse("donor-home")).json()
    assert body["eligible"] is True and body["next_eligible_date"] is None
    assert 0 < len(body["places"]) <= 4
    assert body["places"][0]["governorate"] == "giza"


def test_group_needed_alert(donor_client):
    # No O- units in stock at all → O- is critical; an O- donor can give to every group.
    client, _ = donor_client(blood_group="O-")
    alerts = client.get(reverse("donor-home")).json()["alerts"]
    exact = [a for a in alerts if a["exact"]]
    assert exact and exact[0]["blood_group"] == "O-"


def test_history_and_certificate_are_own_only(donor_client, make_donor):
    client, donor = donor_client(last_donation=date(2026, 1, 10))
    other = make_donor(last_donation=date(2026, 2, 1))
    rows = client.get(reverse("donor-donations")).json()["results"]
    assert [r["donated_on"] for r in rows] == ["2026-01-10"]
    mine = Donation.objects.get(donor=donor)
    cert = client.get(reverse("donor-certificate", args=[mine.pk])).json()
    assert cert["donor_code"] == donor.donor_code and cert["certificate_no"].startswith("BB-2026-")
    theirs = Donation.objects.get(donor=other)
    assert client.get(reverse("donor-certificate", args=[theirs.pk])).status_code == 404


def test_history_never_exposes_units_or_patients(donor_client):
    client, _ = donor_client(last_donation=date(2026, 1, 10))
    row = client.get(reverse("donor-donations")).json()["results"][0]
    assert set(row) == {"id", "donated_on", "place", "volume_ml", "certificate_no"}


def test_preferences_update_channels_quiet_hours_and_pause(donor_client):
    client, donor = donor_client()
    until = (timezone.localdate() + timedelta(days=14)).isoformat()
    res = client.patch(
        reverse("donor-preferences"),
        {"quiet_start": "22:00", "quiet_end": "08:00", "paused_until": until},
        format="json",
    )
    assert res.status_code == 200
    donor.refresh_from_db()
    assert donor.quiet_start == time(22) and donor.quiet_end == time(8)
    assert donor.paused_until.isoformat() == until
    assert client.get(reverse("donor-home")).json()["alerts_active"] is False


def test_stopping_alerts_is_recorded_with_a_timestamp(donor_client):
    client, donor = donor_client()
    before = donor.consent_updated_at
    res = client.patch(reverse("donor-preferences"), {"consent_messages": False}, format="json")
    assert res.status_code == 200 and res.json()["consent_messages"] is False
    donor.refresh_from_db()
    assert donor.consent_updated_at > before
    record = ConsentRecord.objects.filter(donor=donor).first()
    assert record.consent_messages is False and record.source == "donor"
    assert res.json()["history"][0]["consent_messages"] is False


@pytest.mark.parametrize(
    "patch,field",
    [
        ({"notify_email": True}, "notify_email"),  # no email address on the account
        ({"quiet_start": "22:00"}, "quiet_end"),  # half-set quiet hours
        ({"paused_until": "2020-01-01"}, "paused_until"),  # in the past
        ({"notify_whatsapp": False}, "notify_whatsapp"),  # no channel left while consenting
    ],
)
def test_preferences_validation(donor_client, patch, field):
    client, _ = donor_client()
    res = client.patch(reverse("donor-preferences"), patch, format="json")
    assert res.status_code == 400
    assert field in res.json()["error"]["details"]["fields"]


def test_paused_or_stopped_donors_are_never_proposed_for_outreach(make_donor):
    today = timezone.localdate()
    active = make_donor("O-")
    paused = make_donor("O-")
    paused.paused_until = today + timedelta(days=3)
    paused.save()
    silent = make_donor("O-")
    silent.notify_whatsapp = silent.notify_email = False
    silent.save()
    assert eligible_donors_for("O-", today=today) == [active]


def test_place_is_given_in_both_languages(donor_client):
    from apps.places.models import Centre

    client, donor = donor_client()
    centre = Centre.objects.create(
        name_en="Main Centre",
        name_ar="المركز الرئيسي",
        address_en="x",
        address_ar="x",
        governorate="cairo",
        latitude=30,
        longitude=31,
        opens="09:00",
        closes="21:00",
    )
    Donation.objects.create(donor=donor, donated_on=date(2026, 3, 1), place_label=centre.name_ar)
    Donation.objects.create(donor=donor, donated_on=date(2026, 1, 1), place_label="Old hospital")
    rows = client.get(reverse("donor-donations")).json()["results"]
    assert rows[0]["place"] == {"en": "Main Centre", "ar": "المركز الرئيسي"}
    assert rows[1]["place"] == {"en": "Old hospital", "ar": "Old hospital"}
