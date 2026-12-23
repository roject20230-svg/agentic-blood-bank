"""The whole journey through the public API, role by role (runs in CI before every merge):

donor signs up -> admin verifies -> staff record the donation -> lab screens the bag ->
it is in stock -> hospital asks -> staff reserve and issue -> the donor sees they helped.
"""

from __future__ import annotations

import pytest
from django.urls import reverse
from rest_framework.test import APIClient

from apps.blood_requests.models import HospitalStaffProfile
from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def _login(username: str, portal: str, password: str = TEST_PASSWORD) -> APIClient:
    client = APIClient()
    res = client.post(
        reverse("login"), {"username": username, "password": password, "portal": portal}, format="json"
    )
    assert res.status_code == 200, res.json()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.json()['access']}")
    return client


def _ok(res, status: int = 200):
    assert res.status_code == status, res.content
    return res.json()


def test_from_sign_up_to_a_patient_helped(make_user, make_hospital):
    for role in ("admin", "staff", "lab"):
        make_user(role=role, username=role)
    HospitalStaffProfile.objects.create(
        user=make_user(role="requester", username="hospital"), hospital=make_hospital("kasr-alainy")
    )

    # 1. A donor signs up on the website.
    code = _ok(
        APIClient().post(
            reverse("donor-register"),
            {
                "full_name": "Mariam Ahmed Hassan",
                "national_id": "29901011234567",
                "phone": "01012345678",
                "sex": "female",
                "governorate": "cairo",
                "blood_group": "O-",
                "channel": "whatsapp",
                "consent_messages": True,
                "username": "mariam_h",
                "password": "Strong-pass-2026",
            },
            format="json",
        ),
        201,
    )["donor_code"]
    donor = _login("mariam_h", "donor", "Strong-pass-2026")
    assert _ok(donor.get(reverse("donor-home")))["eligible"] is True

    # 2. An admin checks the ID card and verifies the donor.
    admin = _login("admin", "admin")
    assert code in [d["donor_code"] for d in _ok(admin.get(reverse("admin-pending-donors")))["results"]]
    _ok(admin.post(reverse("admin-verify-donor", args=[code])))

    # 3. Staff record the donation: the bag starts in quarantine, not in stock.
    staff = _login("staff", "staff")
    _ok(
        staff.post(
            reverse("donations"),
            {
                "donor_code": code,
                "place_label": "Main centre",
                "volume_ml": 450,
                "blood_group": "O-",
                "component": "rbc",
                "health_check_confirmed": True,
            },
            format="json",
        ),
        201,
    )

    def stock() -> int:
        return next(r["available"] for r in _ok(staff.get(reverse("stock-summary"))) if r["blood_group"] == "O-")

    def stage() -> str:
        return _ok(donor.get(reverse("donor-journey")))["donations"][0]["stage"]

    before = stock()
    assert stage() == "testing"
    assert _ok(donor.get(reverse("donor-home")))["eligible"] is False

    # 4. The lab screens the bag: all negative, released to stock.
    lab = _login("lab", "staff")
    bag = _ok(lab.get(reverse("lab-queue")))["results"][0]
    assert "donor" not in bag  # the lab never sees who donated
    markers = dict.fromkeys(("hiv", "hbv", "hcv", "syphilis", "malaria"), "negative")
    _ok(
        lab.post(
            reverse("lab-screening", args=[bag["unit_number"]]),
            {**markers, "confirmed_group": "O-", "decision": "pass"},
            format="json",
        ),
        201,
    )
    assert stock() == before + 1
    assert stage() == "ready"

    # 5. The hospital asks for one bag; staff reserve it and issue it.
    hospital = _login("hospital", "hospital")
    request = _ok(
        hospital.post(
            reverse("hospital-own-requests"),
            {"blood_group": "O-", "component": "rbc", "units": 1, "urgency": "urgent", "patient_ref": "KA-1234"},
            format="json",
        ),
        201,
    )["code"]
    unit = _ok(staff.get(reverse("units"), {"search": bag["unit_number"]}))["results"][0]["id"]
    _ok(staff.post(reverse("hospital-request-reserve", args=[request]), {"unit_ids": [unit]}, format="json"))
    _ok(staff.post(reverse("hospital-request-issue", args=[request])))

    # 6. Everyone sees the end of the story.
    assert _ok(hospital.get(reverse("hospital-own-request", args=[request])))["status"] == "issued"
    assert stage() == "helped"
    assert stock() == before
    actions = set(AuditLog.objects.values_list("action", flat=True))
    assert {"donor.registered", "donor.verified", "unit.released", "hospital_request.issued"} <= actions
