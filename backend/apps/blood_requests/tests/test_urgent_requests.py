"""Tests for urgent requests: public submit (FR-45), staff workflow (FR-46), live status (FR-47/48)."""
from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.blood_requests.models import Hospital, UrgentRequest
from apps.core.models import AuditLog

pytestmark = pytest.mark.django_db


@pytest.fixture
def hospital():
    return Hospital.objects.create(slug="kasr-alainy", name_en="Kasr Al Ainy", name_ar="قصر العيني")


def payload(**overrides):
    data = {
        "hospital_id": "kasr-alainy",
        "ward": "ICU",
        "blood_group": "A-",
        "component": "rbc",
        "units": 3,
        "urgency": "critical",
        "needed_by": (timezone.now() + timedelta(hours=6)).isoformat(),
        "patient_ref": "KA-1102",
        "notes": "",
        "contact_name": "Dr. Test",
        "contact_phone": "01112223334",
        "doctor_confirmed": True,
    }
    return {**data, **overrides}


def create(client, **overrides):
    return client.post(reverse("urgent-requests"), payload(**overrides), format="json")


def status_of(client, code):
    return client.get(reverse("urgent-request-status", args=[code]))


def test_hospitals_list(api_client, hospital):
    Hospital.objects.create(slug="closed", name_en="Closed", name_ar="مغلق", is_active=False)
    assert api_client.get(reverse("hospitals")).json() == [
        {"id": "kasr-alainy", "name": {"en": "Kasr Al Ainy", "ar": "قصر العيني"}}
    ]


def test_create_returns_code_and_starts_received(api_client, hospital):
    res = create(api_client)
    assert res.status_code == 201
    code = res.json()["code"]
    assert code.startswith(f"UR-{timezone.localdate().year}-")
    body = status_of(api_client, code.lower()).json()
    assert body["stage"] == "received"
    assert body["units_requested"] == 3 and body["units_ready"] == 0
    assert [h["stage"] for h in body["history"]] == ["received"]
    # Public status never exposes contact or patient data.
    assert not {"contact_phone", "contact_name", "patient_ref"} & set(body)
    assert AuditLog.objects.filter(action="urgent_request.created").exists()


@pytest.mark.parametrize(
    ("overrides", "field"),
    [
        ({"needed_by": (timezone.now() - timedelta(hours=1)).isoformat()}, "needed_by"),
        ({"contact_phone": "123"}, "contact_phone"),
        ({"doctor_confirmed": False}, "doctor_confirmed"),
        ({"units": 11}, "units"),
        ({"hospital_id": "unknown"}, "hospital_id"),
    ],
)
def test_create_validation(api_client, hospital, overrides, field):
    res = create(api_client, **overrides)
    assert res.status_code == 400
    assert field in res.json()["error"]["details"]["fields"]


def test_unknown_code_is_404(api_client):
    res = status_of(api_client, "UR-2026-99999")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "not_found"


def test_staff_walk_the_request_to_delivered(api_client, auth_client, hospital):
    code = create(api_client).json()["code"]
    staff_client, staff = auth_client(role="staff")
    url = reverse("urgent-request-advance", args=[code])

    assert staff_client.post(url, {}, format="json").json()["stage"] == "verified"
    body = staff_client.post(url, {"units_ready": 1}, format="json").json()
    assert (body["stage"], body["units_ready"]) == ("matching", 1)
    body = staff_client.post(url, {}, format="json").json()
    assert (body["stage"], body["units_ready"]) == ("ready", 3)
    body = staff_client.post(url, {}, format="json").json()
    assert body["stage"] == "delivered"
    assert [h["stage"] for h in body["history"]] == ["received", "verified", "matching", "ready", "delivered"]

    closed = staff_client.post(url, {}, format="json")
    assert closed.status_code == 409
    assert closed.json()["error"]["code"] == "request_closed"
    assert AuditLog.objects.filter(action="urgent_request.advanced", actor=staff).count() == 4


def test_units_ready_cannot_exceed_request(api_client, auth_client, hospital):
    code = create(api_client).json()["code"]
    staff_client, _ = auth_client(role="staff")
    res = staff_client.post(reverse("urgent-request-advance", args=[code]), {"units_ready": 9}, format="json")
    assert res.status_code == 400
    assert UrgentRequest.objects.get(code=code).stage == "received"


def test_reject_stops_the_request(api_client, auth_client, hospital):
    code = create(api_client).json()["code"]
    staff_client, _ = auth_client(role="staff")
    res = staff_client.post(reverse("urgent-request-reject", args=[code]), {"note": "Not confirmed"}, format="json")
    assert res.status_code == 200
    body = status_of(api_client, code).json()
    assert body["rejected"] is True
    assert [h["stage"] for h in body["history"]] == ["received"]
    assert staff_client.post(reverse("urgent-request-advance", args=[code]), {}, format="json").status_code == 409


@pytest.mark.parametrize("role", ["donor", "requester", "lab"])
def test_only_staff_can_move_requests(api_client, auth_client, hospital, role):
    code = create(api_client).json()["code"]
    client, _ = auth_client(role=role)
    assert client.post(reverse("urgent-request-advance", args=[code]), {}, format="json").status_code == 403
