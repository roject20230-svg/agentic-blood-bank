"""Staff donor screens: lookup (FR-07), walk-in registration, list, and recording donations (FR-20)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.models import AuditLog
from apps.donors.models import Donor
from apps.inventory.models import BloodUnit

pytestmark = pytest.mark.django_db


def walk_in(**overrides):
    data = {
        "full_name": "Hany Adel Samir",
        "national_id": "29505051234567",
        "phone": "01112345678",
        "sex": "male",
        "governorate": "giza",
        "blood_group": None,
        "channel": "whatsapp",
        "consent_messages": False,
    }
    return {**data, **overrides}


@pytest.fixture
def staff(auth_client):
    client, _ = auth_client(role="staff")
    return client


def test_lookup_by_national_id_in_body(staff, make_donor):
    donor = make_donor()
    national_id = f"299010112{1:05d}"
    found = staff.post(reverse("donor-lookup"), {"national_id": national_id}, format="json").json()
    assert found["found"] is True and found["donor"]["donor_code"] == donor.donor_code
    assert "national_id" not in found["donor"] and found["donor"]["masked_national_id"].endswith(national_id[-4:])
    assert (
        staff.post(reverse("donor-lookup"), {"national_id": "29505051234567"}, format="json").json()["found"] is False
    )


def test_staff_registers_walk_in_without_login_and_without_consent(staff):
    res = staff.post(reverse("donors"), walk_in(), format="json")
    assert res.status_code == 201
    donor = Donor.objects.select_related("user").get(donor_code=res.json()["donor_code"])
    assert donor.user.has_usable_password() is False
    assert donor.consent_messages is False and donor.consent_updated_at is None
    assert AuditLog.objects.get(action="donor.registered").details["by_staff"] is True
    duplicate = staff.post(reverse("donors"), walk_in(full_name="Someone Else Here"), format="json")
    assert duplicate.status_code == 409 and duplicate.json()["error"]["code"] == "national_id_taken"


def test_list_search_filters_and_eligibility(staff, make_donor):
    today = timezone.localdate()
    recent = make_donor("A+", last_donation=today - timedelta(days=10))
    ready = make_donor("A+", last_donation=today - timedelta(days=100))
    make_donor("O-")
    assert staff.get(reverse("donors"), {"blood_group": "A+"}).json()["count"] == 2
    eligible = staff.get(reverse("donors"), {"blood_group": "A+", "eligible": "1"}).json()["results"]
    assert [d["donor_code"] for d in eligible] == [ready.donor_code]
    row = staff.get(reverse("donors"), {"search": recent.donor_code}).json()["results"][0]
    assert row["next_eligible_date"] == str(today - timedelta(days=10) + timedelta(days=90))
    assert staff.get(reverse("donors"), {"search": recent.national_id_last4}).json()["count"] >= 1


def test_record_donation_creates_quarantine_unit(staff, make_donor):
    donor = make_donor("B+")
    res = staff.post(
        reverse("donations"),
        {
            "donor_code": donor.donor_code,
            "place_label": "Main centre",
            "volume_ml": 450,
            "health_check_confirmed": True,
        },
        format="json",
    )
    assert res.status_code == 201
    unit = BloodUnit.objects.get(unit_number=res.json()["unit"]["unit_number"])
    assert (unit.status, unit.blood_group, unit.component) == ("quarantine", "B+", "whole")
    assert unit.unit_number.startswith(f"U-{timezone.localdate().year}-")
    assert unit.expires_on == timezone.localdate() + timedelta(days=35)
    assert AuditLog.objects.filter(action="donation.recorded").exists()


def test_record_donation_blocks_within_90_days(staff, make_donor):
    donor = make_donor("B+", last_donation=timezone.localdate() - timedelta(days=30))
    res = staff.post(
        reverse("donations"),
        {"donor_code": donor.donor_code, "place_label": "Centre", "health_check_confirmed": True},
        format="json",
    )
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "donated_recently"
    assert res.json()["error"]["details"]["next_eligible_date"]


@pytest.mark.parametrize(
    ("donor_group", "payload", "status", "code"),
    [
        ("", {}, 400, "validation_error"),  # first-time donor without a group
        ("A+", {"blood_group": "B+"}, 409, "blood_group_mismatch"),
        ("A+", {"health_check_confirmed": False}, 400, "validation_error"),
        ("A+", {"volume_ml": 900}, 400, "validation_error"),
    ],
)
def test_record_donation_rules(staff, make_donor, donor_group, payload, status, code):
    donor = make_donor(donor_group)
    body = {"donor_code": donor.donor_code, "place_label": "Centre", "health_check_confirmed": True, **payload}
    res = staff.post(reverse("donations"), body, format="json")
    assert res.status_code == status and res.json()["error"]["code"] == code
    assert not BloodUnit.objects.exists()


def test_first_donation_sets_the_donors_group(staff, make_donor):
    donor = make_donor("")
    staff.post(
        reverse("donations"),
        {"donor_code": donor.donor_code, "place_label": "Centre", "blood_group": "AB-", "health_check_confirmed": True},
        format="json",
    )
    donor.refresh_from_db()
    assert donor.blood_group == "AB-"


def test_donor_screens_are_staff_only(auth_client):
    client, _ = auth_client(role="requester")
    assert client.get(reverse("donors")).status_code == 403
    assert client.post(reverse("donations"), {}, format="json").status_code == 403
