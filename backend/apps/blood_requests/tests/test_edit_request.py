"""Editing a waiting request (S-22 by its hospital, S-35 by staff) and notifications that open it."""

from __future__ import annotations

from datetime import timedelta
from importlib import import_module

import pytest
from django.apps import apps
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.blood_requests.hospital import request_timeline
from apps.blood_requests.models import HospitalRequest, HospitalStaffProfile, UrgentRequest
from apps.blood_requests.processing import RequestProcessingService
from apps.notifications.models import Notification

pytestmark = pytest.mark.django_db

NEW = {"blood_group": "A+", "component": "rbc", "units": 2, "urgency": "planned", "patient_ref": "KA-1234"}
EDIT = {**NEW, "blood_group": "O-", "units": 3}


@pytest.fixture
def auth_client(make_user):
    """Like the shared fixture, but every login has its own client (two people act in one test)."""

    def _login(role):
        user, client = make_user(role=role), APIClient()
        client.force_authenticate(user)
        return client, user

    return _login


@pytest.fixture
def sent(auth_client, make_hospital):
    """A requester (logged in) and the code of the request they just sent."""
    client, user = auth_client(role="requester")
    HospitalStaffProfile.objects.create(user=user, hospital=make_hospital("kasr-alainy"))
    return client, user, client.post(reverse("hospital-own-requests"), NEW, format="json").json()["code"]


def _hospital_url(code):
    return reverse("hospital-own-request", args=[code])


def _staff_url(code):
    return reverse("hospital-request-detail", args=[code])


def test_the_new_request_notification_opens_that_request(auth_client, sent):
    staff, user = auth_client(role="staff")
    code = sent[0].post(reverse("hospital-own-requests"), NEW, format="json").json()["code"]
    link = Notification.objects.get(user=user).link
    assert link == f"/dashboard/staff/requests?code={code}"
    listed = staff.get(reverse("hospital-requests"), {"status": "open", "ordering": "-created_at"}).json()
    assert listed["results"][0]["code"] == code


def test_old_notifications_are_pointed_at_their_request(make_user):
    user = make_user(role="staff")
    link = "/dashboard/staff/requests"
    old = Notification.objects.create(user=user, title_en="New request HR-2026-12345", title_ar="x", link=link)
    other = Notification.objects.create(user=user, title_en="Something", title_ar="x", link=link)
    import_module("apps.notifications.migrations.0004_request_links").add_codes(apps, None)
    old.refresh_from_db()
    other.refresh_from_db()
    assert old.link == f"{link}?code=HR-2026-12345" and other.link == link


def test_the_hospital_edits_and_staff_are_told(auth_client, sent):
    client, _, code = sent
    _, staff = auth_client(role="staff")
    body = client.put(_hospital_url(code), EDIT, format="json").json()
    assert (body["blood_group"], body["units"], body["can_edit"]) == ("O-", 3, True)
    note = Notification.objects.get(user=staff)
    assert "2 × A+ → 3 × O-" in note.body_en and note.link.endswith(f"?code={code}")
    assert [e["event"] for e in request_timeline(HospitalRequest.objects.get(code=code))] == ["created", "edited"]


def test_staff_edit_and_the_hospital_is_told(auth_client, sent):
    _, requester, code = sent
    staff, _ = auth_client(role="staff")
    assert staff.put(_staff_url(code), EDIT, format="json").json()["units"] == 3
    assert Notification.objects.get(user=requester).link == f"/dashboard/hospital/requests/{code}"


def test_the_deadline_moves_only_with_the_urgency(sent):
    client, _, code = sent
    before = HospitalRequest.objects.get(code=code).needed_by
    client.put(_hospital_url(code), EDIT, format="json")
    assert HospitalRequest.objects.get(code=code).needed_by == before
    client.put(_hospital_url(code), {**EDIT, "urgency": "critical"}, format="json")
    assert HospitalRequest.objects.get(code=code).needed_by < timezone.now() + timedelta(hours=7)


def test_saving_without_a_change_tells_nobody(auth_client, sent):
    client, _, code = sent
    _, staff = auth_client(role="staff")
    assert client.put(_hospital_url(code), NEW, format="json").status_code == 200
    assert not Notification.objects.filter(user=staff).exists()


def test_not_editable_once_units_are_reserved(auth_client, sent, make_blood_unit):
    client, _, code = sent
    staff, _ = auth_client(role="staff")
    request = HospitalRequest.objects.get(code=code)
    RequestProcessingService().reserve(request, unit_ids=[make_blood_unit("A+").pk])
    for c, url in ((client, _hospital_url(code)), (staff, _staff_url(code))):
        assert c.get(url).json()["can_edit"] is False
        res = c.put(url, EDIT, format="json")
        assert res.status_code == 409 and res.json()["error"]["code"] == "request_not_editable"


def test_a_request_from_an_urgent_one_is_not_editable(auth_client, sent):
    client, _, code = sent
    request = HospitalRequest.objects.get(code=code)
    request.source_urgent = UrgentRequest.objects.create(
        code="UR-2026-11111", hospital=request.hospital, ward="ICU", blood_group="A+", component="rbc", units=2,
        urgency="planned", needed_by=request.needed_by, patient_ref="KA-1", contact_name="Dr", contact_phone="010",
        doctor_confirmed=True, stage="verified",
    )  # fmt: skip
    request.save()
    assert client.put(_hospital_url(code), EDIT, format="json").status_code == 409


def test_other_people_cannot_edit(auth_client, sent, make_hospital):
    _, _, code = sent
    other, user = auth_client(role="requester")
    HospitalStaffProfile.objects.create(user=user, hospital=make_hospital("el-sahel"))
    assert other.put(_hospital_url(code), EDIT, format="json").status_code == 404
    assert other.put(_staff_url(code), EDIT, format="json").status_code == 403
    donor, _ = auth_client(role="donor")
    assert donor.put(_staff_url(code), EDIT, format="json").status_code == 403


@pytest.mark.parametrize("bad", [{"units": 11}, {"blood_group": "X"}, {"patient_ref": "01012345678"}])
def test_bad_values_are_refused(sent, bad):
    client, _, code = sent
    assert client.put(_hospital_url(code), {**EDIT, **bad}, format="json").status_code == 400
