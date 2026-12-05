"""Tests for donor registration: service rules (FR-07/10/11) and POST /api/donors/register/."""
from __future__ import annotations

import pytest
from django.urls import reverse

from apps.accounts.models import User
from apps.core import crypto
from apps.core.models import AuditLog
from apps.donors.models import Donor

pytestmark = pytest.mark.django_db

URL = "donor-register"


def payload(**overrides):
    data = {
        "full_name": "Mariam Ahmed Hassan",
        "national_id": "29901011234567",
        "phone": "010 1234 5678",
        "email": "",
        "sex": "female",
        "governorate": "cairo",
        "blood_group": "O-",
        "channel": "whatsapp",
        "consent_messages": True,
        "username": "mariam_h",
        "password": "Strong-pass-2026",
    }
    return {**data, **overrides}


def register(client, **overrides):
    return client.post(reverse(URL), payload(**overrides), format="json")


def test_register_creates_user_and_donor_with_encrypted_id(api_client):
    res = register(api_client)
    assert res.status_code == 201
    donor = Donor.objects.select_related("user").get(donor_code=res.json()["donor_code"])
    assert donor.user.role == User.Role.DONOR
    assert donor.user.first_name == "Mariam" and donor.user.last_name == "Ahmed Hassan"
    assert donor.user.phone == "01012345678"
    assert donor.user.check_password("Strong-pass-2026")
    assert donor.national_id_last4 == "4567"
    assert "29901011234567" not in donor.national_id_encrypted
    assert crypto.decrypt(donor.national_id_encrypted) == "29901011234567"
    assert donor.consent_messages and donor.consent_updated_at is not None
    row = AuditLog.objects.get(action="donor.registered")
    assert "29901011234567" not in str(row.details)


def test_one_donor_per_national_id(api_client):
    register(api_client)
    res = register(api_client, username="someone_else")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "national_id_taken"


def test_username_taken(api_client):
    register(api_client)
    res = register(api_client, national_id="30001011234567")
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "username_taken"


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"national_id": "29902301234567"}, "national_id"),  # impossible date
        ({"national_id": "31501011234567"}, "national_id"),  # 2015: too young
        ({"phone": "01312345678"}, "phone"),
        ({"channel": "email", "email": ""}, "email"),
        ({"consent_messages": False}, "consent_messages"),
        ({"password": "1234567890"}, "password"),
        ({"governorate": "atlantis"}, "governorate"),
        ({"username": "bad name!"}, "username"),
    ],
)
def test_validation_errors_point_at_the_field(api_client, overrides, field):
    res = register(api_client, **overrides)
    assert res.status_code == 400
    assert field in res.json()["error"]["details"]["fields"]
    assert not Donor.objects.exists()


def test_unknown_blood_group_is_allowed(api_client):
    res = register(api_client, blood_group=None)
    assert res.status_code == 201
    assert Donor.objects.get().blood_group == ""


def test_eligibility_endpoint(api_client):
    res = api_client.post(
        reverse("eligibility-check"),
        {
            "age": 30,
            "weight_kg": 70,
            "last_donation": None,
            "feels_well": True,
            "antibiotics_last_7_days": True,
            "recent": [],
            "conditions": [],
        },
        format="json",
    )
    assert res.status_code == 200
    assert res.json()["status"] == "temporary"
    assert res.json()["reasons"] == ["antibiotics"]
    assert res.json()["next_eligible_date"]


def test_eligibility_rejects_unknown_condition(api_client):
    res = api_client.post(
        reverse("eligibility-check"),
        {"age": 30, "weight_kg": 70, "last_donation": None, "feels_well": True,
         "antibiotics_last_7_days": False, "recent": [], "conditions": ["flu"]},
        format="json",
    )
    assert res.status_code == 400
