"""Request processing (S-35): reserve/release/issue/reject, and urgent verification (S-36, FR-46/48)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.blood_requests.models import HospitalRequest, UrgentRequest, UrgentRequestEvent
from apps.blood_requests.processing import RequestProcessingService
from apps.blood_requests.services import UrgentRequestService
from apps.core.exceptions import Conflict, ValidationFailed
from apps.inventory.models import BloodUnit
from apps.notifications.models import Notification, OutreachCampaign

pytestmark = pytest.mark.django_db


@pytest.fixture
def request_factory(make_hospital):
    def _make(group="A+", component="rbc", units=2, **kwargs):
        return RequestProcessingService().create(
            hospital=make_hospital(),
            blood_group=group,
            component=component,
            units=units,
            urgency="urgent",
            needed_by=timezone.now() + timedelta(hours=6),
            patient_ref="P-1",
            **kwargs,
        )

    return _make


def test_reserve_partial_then_full_then_issue(request_factory, make_blood_unit):
    req = request_factory(units=2)
    a, b = make_blood_unit("A+"), make_blood_unit("O-")
    service = RequestProcessingService()
    assert service.reserve(req, unit_ids=[a.pk]).status == HospitalRequest.Status.PARTIAL
    with pytest.raises(Conflict):
        service.issue(req)  # not fully reserved
    assert service.reserve(req, unit_ids=[b.pk]).status == HospitalRequest.Status.RESERVED
    issued = service.issue(req)
    assert issued.status == HospitalRequest.Status.ISSUED
    assert set(BloodUnit.objects.values_list("status", flat=True)) == {"issued"}


@pytest.mark.parametrize(
    ("unit_kwargs", "error"),
    [
        ({"blood_group": "B+"}, ValidationFailed),  # incompatible
        ({"blood_group": "A+", "component": "plasma"}, ValidationFailed),  # wrong component
        ({"blood_group": "A+", "status": "quarantine"}, Conflict),  # not released by the lab
        ({"blood_group": "A+", "expires_in": -1}, ValidationFailed),  # expired
    ],
)
def test_reserve_refuses_unsafe_units(request_factory, make_blood_unit, unit_kwargs, error):
    req = request_factory()
    unit = make_blood_unit(**unit_kwargs)
    with pytest.raises(error):
        RequestProcessingService().reserve(req, unit_ids=[unit.pk])
    unit.refresh_from_db()
    assert unit.reserved_for is None


def test_cannot_reserve_more_than_requested(request_factory, make_blood_unit):
    req = request_factory(units=1)
    units = [make_blood_unit("A+").pk for _ in range(2)]
    with pytest.raises(ValidationFailed):
        RequestProcessingService().reserve(req, unit_ids=units)


def test_release_and_reject_put_units_back(request_factory, make_blood_unit):
    req = request_factory(units=2)
    a, b = make_blood_unit("A+"), make_blood_unit("A+")
    service = RequestProcessingService()
    service.reserve(req, unit_ids=[a.pk, b.pk])
    assert service.release(req, unit_ids=[a.pk]).status == HospitalRequest.Status.PARTIAL
    rejected = service.reject(req, reason="Patient transferred")
    assert rejected.status == HospitalRequest.Status.REJECTED
    assert set(BloodUnit.objects.values_list("status", flat=True)) == {"available"}
    with pytest.raises(Conflict):
        service.reserve(req, unit_ids=[a.pk])


def _urgent(hospital, units=2, group="A+"):
    request = UrgentRequest.objects.create(
        code="UR-2026-11111",
        hospital=hospital,
        ward="ICU",
        blood_group=group,
        component="rbc",
        units=units,
        urgency="critical",
        needed_by=timezone.now() + timedelta(hours=4),
        patient_ref="X-1",
        contact_name="Dr X",
        contact_phone="01000000000",
        doctor_confirmed=True,
    )
    UrgentRequestEvent.objects.create(request=request, stage="received")
    return request


def test_verify_creates_processing_request_and_proposes_alert_when_short(make_hospital, make_donor, make_blood_unit):
    make_donor("A+")
    make_blood_unit("A+")  # 1 of 2 in stock -> short
    urgent = UrgentRequestService().verify(_urgent(make_hospital()))
    assert urgent.stage == "verified"
    linked = HospitalRequest.objects.get(source_urgent=urgent)
    assert (linked.units, linked.status) == (2, "pending")
    campaign = OutreachCampaign.objects.get(kind="urgent_alert", urgent_request=urgent)
    assert campaign.status == "draft" and campaign.recipients.count() == 1  # proposed, never sent
    with pytest.raises(Conflict):
        UrgentRequestService().verify(urgent)


def test_no_alert_when_stock_covers_it(make_hospital, make_blood_unit):
    make_blood_unit("A+")
    make_blood_unit("A+")
    UrgentRequestService().verify(_urgent(make_hospital()))
    assert not OutreachCampaign.objects.exists()


def test_processing_drives_the_public_status(make_hospital, make_blood_unit):
    urgent = UrgentRequestService().verify(_urgent(make_hospital()))
    linked = HospitalRequest.objects.get(source_urgent=urgent)
    a, b = make_blood_unit("A+"), make_blood_unit("A+")
    service = RequestProcessingService()
    service.reserve(linked, unit_ids=[a.pk])
    urgent.refresh_from_db()
    assert (urgent.stage, urgent.units_ready) == ("matching", 1)
    service.reserve(linked, unit_ids=[b.pk])
    service.issue(linked)
    urgent.refresh_from_db()
    assert (urgent.stage, urgent.units_ready) == ("delivered", 2)
    stages = list(urgent.events.values_list("stage", flat=True))
    assert stages == ["received", "verified", "matching", "ready", "delivered"]


def test_rejecting_linked_request_rejects_the_public_one(make_hospital):
    urgent = UrgentRequestService().verify(_urgent(make_hospital()))
    RequestProcessingService().reject(HospitalRequest.objects.get(source_urgent=urgent), reason="Not confirmed")
    urgent.refresh_from_db()
    assert urgent.rejected is True


def test_staff_endpoints(auth_client, request_factory, make_blood_unit, make_user):
    requester = make_user(role="requester")
    req = request_factory(units=1)
    req.requested_by = requester
    req.save()
    unit = make_blood_unit("A+")
    client, _ = auth_client(role="staff")
    queue = client.get(reverse("hospital-requests"), {"status": "open"}).json()
    assert queue["count"] == 1
    detail = client.get(reverse("hospital-request-detail", args=[req.code])).json()
    assert [u["unit_number"] for u in detail["suggested_units"]] == [unit.unit_number]
    body = client.post(
        reverse("hospital-request-reserve", args=[req.code]), {"unit_ids": [unit.pk]}, format="json"
    ).json()
    assert body["status"] == "reserved" and body["suggested_units"] == []
    assert (
        client.post(reverse("hospital-request-issue", args=[req.code]), {}, format="json").json()["status"] == "issued"
    )
    assert Notification.objects.filter(user=requester, kind="request_update").exists()


def test_urgent_review_list_and_verify_endpoint(auth_client, make_hospital):
    urgent = _urgent(make_hospital())
    client, _ = auth_client(role="staff")
    rows = client.get(reverse("urgent-requests-review"), {"open": "1"}).json()["results"]
    assert rows[0]["contact_phone"] == "01000000000"  # staff need it to call the hospital
    res = client.post(reverse("urgent-request-verify", args=[urgent.code]), {}, format="json")
    assert res.json()["stage"] == "verified" and res.json()["hospital_request_code"].startswith("HR-")


@pytest.mark.parametrize("role", ["donor", "lab", "requester"])
def test_processing_is_staff_only(auth_client, request_factory, role):
    req = request_factory()
    client, _ = auth_client(role=role)
    assert client.post(reverse("hospital-request-issue", args=[req.code]), {}, format="json").status_code == 403
