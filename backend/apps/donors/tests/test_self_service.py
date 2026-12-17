"""Term-2 donor self-service: booking (FR-49), blood journey (FR-51), privacy centre (FR-57)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.models import AuditLog
from apps.notifications.models import Notification
from apps.places.models import Centre

pytestmark = pytest.mark.django_db


def _client(user):
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(user).access_token}")
    return client


@pytest.fixture
def centre(db):
    return Centre.objects.create(
        type=Centre.Type.MAIN_CENTRE,
        name_en="Main centre",
        name_ar="المركز الرئيسي",
        governorate="cairo",
        latitude="30.05",
        longitude="31.24",
    )


def test_booking_flow(make_donor, centre, auth_client):
    donor = make_donor("O-")
    client = _client(donor.user)
    info = client.get(reverse("donor-appointments")).json()
    assert info["centres"][0]["id"] == centre.pk
    day = (timezone.localdate() + timedelta(days=3)).isoformat()
    res = client.post(
        reverse("donor-appointments"), {"centre": centre.pk, "day": day, "slot": "morning"}, format="json"
    )
    assert res.status_code == 201, res.json()
    code = res.json()["code"]
    again = client.post(
        reverse("donor-appointments"), {"centre": centre.pk, "day": day, "slot": "evening"}, format="json"
    )
    assert again.status_code == 409
    staff, _ = auth_client(role="staff")
    listed = staff.get(reverse("staff-appointments"), {"day": day}).json()
    assert listed["results"][0]["donor_code"] == donor.donor_code
    assert client.post(reverse("donor-appointment-cancel", args=[code])).json()["status"] == "cancelled"


def test_booking_respects_the_donation_interval(make_donor, centre):
    donor = make_donor("O-", last_donation=timezone.localdate() - timedelta(days=80))  # 10 days left
    day = (timezone.localdate() + timedelta(days=3)).isoformat()
    res = _client(donor.user).post(
        reverse("donor-appointments"), {"centre": centre.pk, "day": day, "slot": "morning"}, format="json"
    )
    assert res.status_code == 400


def test_journey_hides_screening_results(make_donor, make_blood_unit):
    donor = make_donor("A+", last_donation=timezone.localdate() - timedelta(days=10))
    donation = donor.donations.first()
    unit = make_blood_unit("A+", status="discarded")
    unit.donation = donation
    unit.save()
    body = _client(donor.user).get(reverse("donor-journey")).json()
    assert body["donations"][0]["stage"] == "ended"


def test_privacy_centre(make_donor, auth_client, make_user):
    donor = make_donor("B+")
    staff, _ = auth_client(role="staff")
    staff.get(reverse("donor-detail", args=[donor.donor_code]))
    client = _client(donor.user)
    privacy = client.get(reverse("donor-privacy")).json()
    assert privacy["access_log"][0]["role"] == "staff"
    export = client.get(reverse("donor-export"))
    assert export.status_code == 200 and donor.donor_code.encode() in export.content
    assert b"299010112" not in export.content  # never the full national ID
    make_user(role="admin")
    assert client.post(reverse("donor-delete-request")).json()["deletion_requested_at"]
    assert Notification.objects.filter(kind="deletion_request").exists()
    assert AuditLog.objects.filter(action="donor.deletion_requested").exists()


def test_other_roles_cannot_use_donor_self_service(auth_client):
    client, _ = auth_client(role="staff")
    assert client.get(reverse("donor-privacy")).status_code == 403
