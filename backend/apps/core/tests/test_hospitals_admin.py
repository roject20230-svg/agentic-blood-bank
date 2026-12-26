"""S-59 hospitals admin (official phone + location) and the S-54 email check."""

from __future__ import annotations

import pytest
from django.core import mail
from django.urls import reverse

from apps.blood_requests.models import Hospital
from apps.core.models import AuditLog

pytestmark = pytest.mark.django_db


def test_admin_adds_and_edits_a_hospital(auth_client):
    client, _ = auth_client(role="admin")
    res = client.post(
        reverse("admin-hospitals"),
        {
            "name_en": "Dar El Fouad",
            "name_ar": "دار الفؤاد",
            "phone": "0238356000",
            "governorate": "giza",
            "latitude": "30.0280",
            "longitude": "31.0130",
        },
        format="json",
    )
    assert res.status_code == 201, res.json()
    slug = res.json()["slug"]
    assert slug == "dar-el-fouad"
    res = client.patch(
        reverse("admin-hospital", args=[slug]), {"address_ar": "6 أكتوبر", "is_active": False}, format="json"
    )
    assert res.status_code == 200 and res.json()["is_active"] is False
    assert Hospital.objects.get(slug=slug).address_ar == "6 أكتوبر"
    assert AuditLog.objects.filter(action="hospital.updated").exists()
    assert any(h["slug"] == slug for h in client.get(reverse("admin-hospitals")).json())


def test_hospital_validation(auth_client):
    client, _ = auth_client(role="admin")
    bad_phone = client.post(reverse("admin-hospitals"), {"name_en": "X", "name_ar": "س", "phone": "12"}, format="json")
    assert bad_phone.status_code == 400
    half = client.post(reverse("admin-hospitals"), {"name_en": "Y", "name_ar": "ص", "latitude": "30.1"}, format="json")
    assert half.status_code == 400


@pytest.mark.parametrize("role", ["staff", "requester", "donor"])
def test_hospitals_are_admin_only(auth_client, role):
    client, _ = auth_client(role=role)
    assert client.get(reverse("admin-hospitals")).status_code == 403
    assert client.post(reverse("admin-email-test")).status_code == 403


def test_email_check(auth_client, settings):
    client, _ = auth_client(role="admin", email="admin@bank.test")
    settings.EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
    assert client.get(reverse("admin-email")).json()["configured"] is False
    assert client.post(reverse("admin-email-test")).json()["error"] == "not_configured"
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    res = client.post(reverse("admin-email-test"))
    assert res.status_code == 200 and res.json()["sent"] is True and len(mail.outbox) == 1


def test_the_test_email_goes_to_the_team_not_to_a_made_up_address(auth_client, settings):
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    client, _ = auth_client(role="admin", email="admin@example.com")
    assert client.post(reverse("admin-email-test")).json()["error"] == "no_admin_email"
    settings.MESSAGE_TEST_EMAILS = ["team@gmail.com"]
    body = client.post(reverse("admin-email-test")).json()
    assert body["sent"] is True and body["to"] == "te•••@gmail.com" and mail.outbox[0].to == ["team@gmail.com"]
