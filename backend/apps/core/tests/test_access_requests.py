"""FR-02b team account requests: public form, phone verification, approval, rejection."""

from __future__ import annotations

import pytest
from django.core import mail
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.models import AccessRequest, AuditLog, CentreSettings

pytestmark = pytest.mark.django_db


def _form(**over: object) -> dict[str, object]:
    body = {
        "full_name": "Hany Mostafa Saleh",
        "job_title": "Resident doctor",
        "role": "requester",
        "hospital": "kasr-alainy",
        "work_email": "hany@hospital.example",
        "work_phone": "01011112222",
        "licence_number": "98765",
        "accept_rules": True,
    }
    return {**body, **over}


@pytest.fixture
def hospital(make_hospital):  # type: ignore[no-untyped-def]
    h = make_hospital("kasr-alainy")
    h.phone = "0223650000"
    h.save()
    return h


def _submit(client: APIClient, **over: object) -> str:
    res = client.post(reverse("access-request-create"), _form(**over), format="json")
    assert res.status_code == 201, res.json()
    return res.json()["code"]


def _url(name: str, code: str) -> str:
    return reverse(name, kwargs={"code": code})


def _verify_ok(client: APIClient, code: str) -> None:
    body = {
        "confirmed": True,
        "confirmed_by_name": "Dr. Laila",
        "confirmed_by_title": "HR manager",
        "licence_checked": True,
    }
    res = client.post(_url("admin-access-request-verify", code), body, format="json")
    assert res.status_code == 200, res.json()


# --- Public form -----------------------------------------------------------------------------------


def test_anyone_can_ask_but_gets_no_account(api_client, hospital):
    code = _submit(api_client)
    request = AccessRequest.objects.get(code=code)
    assert request.status == "pending" and request.hospital == hospital
    assert not User.objects.filter(email="hany@hospital.example").exists()
    assert AuditLog.objects.filter(action="access_request.created").exists()


def test_hospital_requesters_must_pick_a_hospital(api_client, hospital):
    res = api_client.post(reverse("access-request-create"), _form(hospital=""), format="json")
    assert res.status_code == 400 and "hospital" in res.json()["error"]["details"]["fields"]


def test_admin_role_cannot_be_requested_and_rules_must_be_accepted(api_client, hospital):
    res = api_client.post(reverse("access-request-create"), _form(role="admin"), format="json")
    assert res.status_code == 400
    res = api_client.post(reverse("access-request-create"), _form(accept_rules=False), format="json")
    assert res.status_code == 400


def test_duplicate_email_gets_the_same_answer_but_is_not_stored(api_client, hospital, make_user):
    make_user(role="staff", email="hany@hospital.example")
    code = _submit(api_client)
    assert code.startswith("TR-") and not AccessRequest.objects.exists()


def test_honeypot_stores_nothing(api_client, hospital):
    res = api_client.post(reverse("access-request-create"), _form(website="spam"), format="json")
    assert res.status_code == 201 and not AccessRequest.objects.exists()


# --- Admin only ------------------------------------------------------------------------------------


@pytest.mark.parametrize("role", ["staff", "lab", "requester", "donor"])
def test_only_admins_see_the_queue(auth_client, role):
    client, _ = auth_client(role)
    assert client.get(reverse("admin-access-requests")).status_code == 403


def test_detail_shows_the_official_number_not_only_the_typed_one(api_client, auth_client, hospital):
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    body = admin.get(_url("admin-access-request", code)).json()
    assert body["official_phone"] == "0223650000" and body["work_phone"] == "01011112222"
    assert body["licence_lookup_url"].startswith("https://")


# --- Verification and decision ---------------------------------------------------------------------


def test_full_flow_verify_then_approve_creates_account_and_sends_invitation(
    api_client, auth_client, hospital, django_capture_on_commit_callbacks
):
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    # Approving before the phone check is refused.
    res = admin.post(_url("admin-access-request-approve", code), {"username": "hany.s"}, format="json")
    assert res.status_code == 409 and res.json()["error"]["code"] == "not_verified"

    _verify_ok(admin, code)
    request = AccessRequest.objects.get(code=code)
    assert request.status == "verified" and request.official_phone_called == "0223650000"

    with django_capture_on_commit_callbacks(execute=True):
        res = admin.post(_url("admin-access-request-approve", code), {"username": "hany.s"}, format="json")
    assert res.status_code == 200 and res.json()["status"] == "approved"
    user = User.objects.get(username="hany.s")
    assert user.role == "requester" and user.hospital_profile.hospital == hospital
    assert not user.has_usable_password()  # the person chooses it from the emailed link
    assert any("hany@hospital.example" in m.to for m in mail.outbox)
    assert AuditLog.objects.filter(action="access_request.approved").exists()


def test_workplace_not_confirming_rejects_at_once(api_client, auth_client, hospital):
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    res = admin.post(_url("admin-access-request-verify", code), {"confirmed": False}, format="json")
    assert res.status_code == 200 and res.json()["status"] == "rejected"
    res = admin.post(_url("admin-access-request-approve", code), {"username": "hany.s"}, format="json")
    assert res.status_code == 409


def test_verification_needs_who_confirmed_and_the_licence_check(api_client, auth_client, hospital):
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    res = admin.post(_url("admin-access-request-verify", code), {"confirmed": True}, format="json")
    assert set(res.json()["error"]["details"]["fields"]) == {"confirmed_by_name", "confirmed_by_title"}
    body = {"confirmed": True, "confirmed_by_name": "Dr. Laila", "confirmed_by_title": "HR"}
    res = admin.post(_url("admin-access-request-verify", code), body, format="json")
    assert "licence_checked" in res.json()["error"]["details"]["fields"]


def test_no_official_phone_means_no_verification(api_client, auth_client, hospital):
    hospital.phone = ""
    hospital.save()
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    res = admin.post(_url("admin-access-request-verify", code), {"confirmed": True}, format="json")
    assert res.status_code == 409 and res.json()["error"]["code"] == "no_official_phone"


def test_staff_requests_use_the_blood_banks_own_number(api_client, auth_client):
    CentreSettings.objects.update_or_create(id=1, defaults={"contact_phone": "0225550000"})
    code = _submit(api_client, role="lab", hospital="", licence_number="")
    admin, _ = auth_client("admin")
    assert admin.get(_url("admin-access-request", code)).json()["official_phone"] == "0225550000"


def test_reject_needs_a_reason(api_client, auth_client, hospital):
    code = _submit(api_client)
    admin, _ = auth_client("admin")
    assert admin.post(_url("admin-access-request-reject", code), {"reason": ""}, format="json").status_code == 400
    res = admin.post(_url("admin-access-request-reject", code), {"reason": "Unknown at the hospital"}, format="json")
    assert res.status_code == 200 and res.json()["rejection_reason"] == "Unknown at the hospital"


def test_four_eyes_rule_needs_a_second_admin(api_client, auth_client, hospital, settings):
    settings.ACCESS_REQUEST_FOUR_EYES = True
    code = _submit(api_client)
    first, _ = auth_client("admin")
    _verify_ok(first, code)
    res = first.post(_url("admin-access-request-approve", code), {"username": "hany.s"}, format="json")
    assert res.status_code == 403 and res.json()["error"]["code"] == "four_eyes"
    second, _ = auth_client("admin")
    assert (
        second.post(_url("admin-access-request-approve", code), {"username": "hany.s"}, format="json").status_code
        == 200
    )
