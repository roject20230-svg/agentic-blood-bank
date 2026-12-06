"""Hospital requester portal (S-20…S-23; FR-26, FR-45, FR-46): own hospital only."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.blood_requests.models import HospitalRequest, HospitalStaffProfile, UrgentRequest, UrgentRequestEvent
from apps.blood_requests.processing import RequestProcessingService
from apps.core.models import AuditLog
from apps.notifications.models import Notification, OutreachCampaign
from apps.notifications.services import OutreachService

pytestmark = pytest.mark.django_db

NEW = {"blood_group": "A+", "component": "rbc", "units": 2, "urgency": "urgent", "patient_ref": "KA-1234"}


@pytest.fixture
def hospital_client(auth_client, make_hospital):
    """A requester of Kasr Al Ainy, logged in."""
    client, user = auth_client(role="requester")
    HospitalStaffProfile.objects.create(user=user, hospital=make_hospital("kasr-alainy"))
    return client, user


def _request_for(hospital, *, ref="X-1", status="pending"):
    request = RequestProcessingService().create(
        hospital=hospital,
        blood_group="O+",
        component="rbc",
        units=1,
        urgency="planned",
        needed_by=timezone.now() + timedelta(days=2),
        patient_ref=ref,
    )
    if status != "pending":
        HospitalRequest.objects.filter(pk=request.pk).update(status=status)
    return request


def _urgent_for(hospital, code="UR-2026-11111", stage="received"):
    urgent = UrgentRequest.objects.create(
        code=code,
        hospital=hospital,
        ward="ICU",
        blood_group="O-",
        component="rbc",
        units=2,
        urgency="critical",
        needed_by=timezone.now() + timedelta(hours=5),
        patient_ref="KA-9",
        contact_name="Dr. Test",
        contact_phone="01000000000",
        doctor_confirmed=True,
        stage=stage,
    )
    UrgentRequestEvent.objects.create(request=urgent, stage="received")
    return urgent


# --- permissions ---------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "name,args",
    [
        ("dashboard-hospital", []),
        ("hospital-own-requests", []),
        ("hospital-urgent", []),
        ("hospital-own-request", ["HR-2026-00001"]),
    ],
)
@pytest.mark.parametrize("role", ["staff", "donor", "lab", "admin"])
def test_other_roles_are_refused(auth_client, role, name, args):
    client, _ = auth_client(role=role)
    assert client.get(reverse(name, args=args)).status_code == 403


def test_requester_without_hospital_is_refused(auth_client):
    client, _ = auth_client(role="requester")
    assert client.get(reverse("hospital-own-requests")).status_code == 403


def test_anonymous_is_refused(api_client):
    assert api_client.get(reverse("hospital-own-requests")).status_code == 401


# --- S-20 / S-21 ---------------------------------------------------------------------------------


def test_list_shows_only_own_hospital(hospital_client, make_hospital):
    client, _ = hospital_client
    mine = _request_for(make_hospital("kasr-alainy"), ref="MINE-1")
    _request_for(make_hospital("ain-shams"), ref="OTHER-1")
    body = client.get(reverse("hospital-own-requests")).json()
    assert [r["code"] for r in body["results"]] == [mine.code]


def test_list_filters_by_status_and_search(hospital_client, make_hospital):
    client, _ = hospital_client
    kasr = make_hospital("kasr-alainy")
    _request_for(kasr, ref="KA-1")
    _request_for(kasr, ref="KA-2", status="issued")
    issued = client.get(reverse("hospital-own-requests"), {"status": "issued"}).json()["results"]
    assert [r["patient_ref"] for r in issued] == ["KA-2"]
    found = client.get(reverse("hospital-own-requests"), {"search": "KA-1"}).json()["results"]
    assert [r["patient_ref"] for r in found] == ["KA-1"]


def test_create_request_sets_deadline_from_urgency_and_notifies_staff(hospital_client, make_user):
    client, user = hospital_client
    make_user(role="staff")
    res = client.post(reverse("hospital-own-requests"), NEW, format="json")
    assert res.status_code == 201
    body = res.json()
    assert body["status"] == "pending" and body["units"] == 2 and body["can_cancel"] is True
    request = HospitalRequest.objects.get(code=body["code"])
    assert request.requested_by == user and request.hospital.slug == "kasr-alainy"
    hours = (request.needed_by - timezone.now()).total_seconds() / 3600
    assert 23 < hours <= 24
    assert Notification.objects.filter(kind="hospital_request").exists()


@pytest.mark.parametrize("ref", ["01012345678", "+20 101 234 5678", "", "  "])
def test_create_refuses_phone_numbers_and_empty_file_numbers(hospital_client, ref):
    client, _ = hospital_client
    res = client.post(reverse("hospital-own-requests"), {**NEW, "patient_ref": ref}, format="json")
    assert res.status_code == 400
    assert "patient_ref" in res.json()["error"]["details"]["fields"]


def test_create_validates_units(hospital_client):
    client, _ = hospital_client
    res = client.post(reverse("hospital-own-requests"), {**NEW, "units": 11}, format="json")
    assert res.status_code == 400


# --- S-22 ----------------------------------------------------------------------------------------


def test_detail_has_timeline_and_units(hospital_client, make_hospital, make_blood_unit):
    client, _ = hospital_client
    request = _request_for(make_hospital("kasr-alainy"))
    unit = make_blood_unit("O+")
    RequestProcessingService().reserve(request, unit_ids=[unit.pk])
    body = client.get(reverse("hospital-own-request", args=[request.code])).json()
    assert [e["event"] for e in body["timeline"]] == ["created", "reserved"]
    assert body["reserved_count"] == 1
    assert body["units_list"][0]["unit_number"] == unit.unit_number
    assert body["can_cancel"] is False


def test_other_hospitals_request_is_not_found(hospital_client, make_hospital):
    client, _ = hospital_client
    other = _request_for(make_hospital("ain-shams"))
    assert client.get(reverse("hospital-own-request", args=[other.code])).status_code == 404
    assert client.post(reverse("hospital-own-request-cancel", args=[other.code])).status_code == 404


def test_cancel_only_while_pending(hospital_client, make_hospital):
    client, _ = hospital_client
    request = _request_for(make_hospital("kasr-alainy"))
    res = client.post(reverse("hospital-own-request-cancel", args=[request.code]))
    assert res.status_code == 200 and res.json()["status"] == "cancelled"
    assert AuditLog.objects.filter(action="hospital_request.cancelled").exists()
    again = client.post(reverse("hospital-own-request-cancel", args=[request.code]))
    assert again.status_code == 409 and again.json()["error"]["code"] == "request_not_pending"


# --- S-23 ----------------------------------------------------------------------------------------


def test_urgent_list_only_names_this_hospital(hospital_client, make_hospital):
    client, _ = hospital_client
    _urgent_for(make_hospital("kasr-alainy"), code="UR-2026-11111")
    _urgent_for(make_hospital("ain-shams"), code="UR-2026-22222")
    codes = [r["code"] for r in client.get(reverse("hospital-urgent"), {"pending": "1"}).json()["results"]]
    assert codes == ["UR-2026-11111"]
    assert "contact_phone" not in client.get(reverse("hospital-urgent")).json()["results"][0]


def test_confirm_verifies_and_creates_processing_request(hospital_client, make_hospital):
    client, user = hospital_client
    urgent = _urgent_for(make_hospital("kasr-alainy"))
    res = client.post(reverse("hospital-urgent-confirm", args=[urgent.code]))
    assert res.status_code == 200
    assert res.json()["confirmed"] is True and res.json()["stage"] == "verified"
    urgent.refresh_from_db()
    assert urgent.hospital_confirmed_by == user
    assert HospitalRequest.objects.filter(source_urgent=urgent).exists()
    again = client.post(reverse("hospital-urgent-confirm", args=[urgent.code]))
    assert again.status_code == 409


def test_reject_needs_a_reason_and_withdraws_alerts(hospital_client, make_hospital, make_user):
    client, _ = hospital_client
    staff = make_user(role="staff")
    urgent = _urgent_for(make_hospital("kasr-alainy"))
    campaign = OutreachService(actor=staff).propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=("x", "x"), urgent_request=urgent
    )
    assert client.post(reverse("hospital-urgent-reject", args=[urgent.code]), {"reason": ""}).status_code == 400
    res = client.post(reverse("hospital-urgent-reject", args=[urgent.code]), {"reason": "We did not send it"})
    assert res.status_code == 200 and res.json()["rejected"] is True
    campaign.refresh_from_db()
    assert campaign.status == "rejected"


def test_cannot_confirm_another_hospitals_urgent_request(hospital_client, make_hospital):
    client, _ = hospital_client
    other = _urgent_for(make_hospital("ain-shams"), code="UR-2026-33333")
    assert client.post(reverse("hospital-urgent-confirm", args=[other.code])).status_code == 404


def test_unconfirmed_urgent_request_cannot_alert_donors(make_hospital, make_user):
    from apps.core.exceptions import Conflict

    staff = make_user(role="staff")
    urgent = _urgent_for(make_hospital("kasr-alainy"))
    campaign = OutreachService(actor=staff).propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=("x", "x"), urgent_request=urgent
    )
    with pytest.raises(Conflict):
        OutreachService(actor=staff).approve(campaign)


def test_new_public_urgent_request_notifies_the_named_hospital(api_client, hospital_client, make_hospital):
    _, user = hospital_client
    make_hospital("kasr-alainy")
    payload = {
        "hospital_id": "kasr-alainy",
        "ward": "ICU",
        "blood_group": "O-",
        "component": "rbc",
        "units": 2,
        "urgency": "critical",
        "needed_by": (timezone.now() + timedelta(hours=4)).isoformat(),
        "patient_ref": "KA-5",
        "contact_name": "Dr. A",
        "contact_phone": "01012345678",
        "doctor_confirmed": True,
    }
    api_client.credentials()
    assert api_client.post(reverse("urgent-requests"), payload, format="json").status_code == 201
    assert Notification.objects.filter(user=user, link="/dashboard/hospital/urgent").exists()


def test_summary_counts(hospital_client, make_hospital):
    client, _ = hospital_client
    kasr = make_hospital("kasr-alainy")
    _request_for(kasr)
    _urgent_for(kasr)
    body = client.get(reverse("dashboard-hospital")).json()
    assert body["open"] == 1 and body["pending"] == 1 and body["urgent_to_confirm"] == 1
