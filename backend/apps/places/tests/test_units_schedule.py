"""Staff manage vans and their schedule (S-37)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.models import AuditLog
from apps.places.models import MobileUnit, UnitVisit

pytestmark = pytest.mark.django_db


def visit_body(day_offset=1, **overrides):
    data = {
        "unit": "BB-MU-050",
        "date": str(timezone.localdate() + timedelta(days=day_offset)),
        "opens": "10:00",
        "closes": "15:00",
        "name_en": "Club",
        "name_ar": "نادٍ",
        "address_en": "Street",
        "address_ar": "شارع",
        "governorate": "cairo",
        "latitude": "30.05",
        "longitude": "31.23",
    }
    return {**data, **overrides}


@pytest.fixture
def staff(auth_client):
    client, _ = auth_client(role="staff")
    client.post(
        reverse("mobile-units"),
        {
            "code": "BB-MU-050",
            "plate": "ا ب ج 1",
            "team_leader_en": "Dr. A",
            "team_leader_ar": "د. أ",
            "registration_valid_until": str(timezone.localdate() + timedelta(days=365)),
            "is_active": True,
        },
        format="json",
    )
    return client


def test_create_unit_and_reject_duplicates(staff):
    assert MobileUnit.objects.filter(code="BB-MU-050").exists()
    dup = staff.post(
        reverse("mobile-units"),
        {
            "code": "BB-MU-050",
            "plate": "x",
            "team_leader_en": "a",
            "team_leader_ar": "b",
            "registration_valid_until": "2030-01-01",
        },
        format="json",
    )
    assert dup.status_code == 409
    assert AuditLog.objects.filter(action="mobile_unit.saved").count() == 1


def test_schedule_rules(staff):
    assert staff.post(reverse("visits"), visit_body(), format="json").status_code == 201
    assert staff.post(reverse("visits"), visit_body(), format="json").json()["error"]["code"] == "visit_clash"
    assert staff.post(reverse("visits"), visit_body(-1), format="json").status_code == 400
    assert staff.post(reverse("visits"), visit_body(2, closes="09:00"), format="json").status_code == 400


def test_deactivated_unit_cannot_be_scheduled_and_disappears_publicly(staff, api_client):
    staff.post(reverse("visits"), visit_body(), format="json")
    staff.patch(reverse("mobile-unit-detail", args=["BB-MU-050"]), {"is_active": False}, format="json")
    assert staff.post(reverse("visits"), visit_body(3), format="json").status_code == 400
    assert api_client.get(reverse("places")).json() == []


def test_cancel_upcoming_visit_but_keep_history(staff):
    visit_id = staff.post(reverse("visits"), visit_body(), format="json").json()["id"]
    assert staff.delete(reverse("visit-detail", args=[visit_id])).status_code == 204
    past = UnitVisit.objects.create(
        unit=MobileUnit.objects.get(code="BB-MU-050"),
        date=timezone.localdate() - timedelta(days=2),
        **{k: v for k, v in visit_body().items() if k not in ("unit", "date")},
    )
    assert staff.delete(reverse("visit-detail", args=[past.pk])).status_code == 409


def test_units_screen_is_staff_only(auth_client):
    client, _ = auth_client(role="requester")
    assert client.get(reverse("mobile-units")).status_code == 403
