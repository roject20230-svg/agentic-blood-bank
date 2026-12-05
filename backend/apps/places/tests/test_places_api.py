"""Tests for places (S-06), van verification (FR-41/42) and van reports (FR-43/44)."""
from __future__ import annotations

from datetime import time, timedelta
from decimal import Decimal

import pytest
from django.db import IntegrityError
from django.urls import reverse
from django.utils import timezone

from apps.core.models import AuditLog
from apps.places.models import Centre, MobileUnit, UnitVisit, VanReport

pytestmark = pytest.mark.django_db

SITE = {
    "name_en": "Site",
    "name_ar": "موقع",
    "address_en": "Street",
    "address_ar": "شارع",
    "governorate": "cairo",
    "latitude": Decimal("30.1"),
    "longitude": Decimal("31.2"),
    "opens": time(10),
    "closes": time(16),
}


def make_unit(code="BB-MU-014", *, valid_days=30, active=True):
    return MobileUnit.objects.create(
        code=code,
        plate="ق ل م 1184",
        team_leader_en="Dr. Heba",
        team_leader_ar="د. هبة",
        registration_valid_until=timezone.localdate() + timedelta(days=valid_days),
        is_active=active,
    )


def visit(unit, offset):
    return UnitVisit.objects.create(unit=unit, date=timezone.localdate() + timedelta(days=offset), **SITE)


def test_places_lists_centre_then_upcoming_registered_visits(api_client):
    Centre.objects.create(**{**SITE, "name_en": "Centre", "opens": time(9), "closes": time(21)})
    ok = make_unit()
    visit(ok, 0)
    visit(ok, -1)  # past: hidden
    visit(ok, 60)  # beyond 30 days: hidden
    visit(make_unit("BB-MU-099", valid_days=-1), 1)  # expired registration: hidden
    visit(make_unit("BB-MU-098", active=False), 1)  # deactivated: hidden

    rows = api_client.get(reverse("places")).json()
    assert [r["kind"] for r in rows] == ["centre", "mobile"]
    assert rows[0]["code"] is None and rows[0]["date"] is None
    mobile = rows[1]
    assert mobile["code"] == "BB-MU-014"
    assert mobile["name"] == {"en": "Site", "ar": "موقع"}
    assert (mobile["opens"], mobile["closes"]) == ("10:00", "16:00")
    assert isinstance(mobile["lat"], float)


def test_database_refuses_invalid_rows():
    unit = make_unit()
    with pytest.raises(IntegrityError):
        UnitVisit.objects.create(unit=unit, date=timezone.localdate(), **{**SITE, "opens": time(17)})


def test_one_visit_per_unit_per_day():
    unit = make_unit()
    visit(unit, 1)
    with pytest.raises(IntegrityError):
        visit(unit, 1)


def test_verify_official_van_returns_details_and_next_visit(api_client):
    unit = make_unit()
    visit(unit, 2)
    res = api_client.get(reverse("mobile-unit-verify"), {"code": " bb-mu-014 "})
    body = res.json()
    assert res.status_code == 200
    assert body["status"] == "verified"
    assert body["van"]["team_leader"] == {"en": "Dr. Heba", "ar": "د. هبة"}
    assert body["van"]["next_visit"]["code"] == "BB-MU-014"


@pytest.mark.parametrize("unit_kwargs", [None, {"valid_days": -1}, {"active": False}])
def test_unknown_expired_or_inactive_vans_are_not_registered(api_client, unit_kwargs):
    if unit_kwargs is not None:
        make_unit(**unit_kwargs)
    body = api_client.get(reverse("mobile-unit-verify"), {"code": "BB-MU-014"}).json()
    assert body == {"status": "not_registered", "code": "BB-MU-014", "van": None}


def test_verify_rejects_malformed_code(api_client):
    res = api_client.get(reverse("mobile-unit-verify"), {"code": "hello"})
    assert res.status_code == 400
    assert "code" in res.json()["error"]["details"]["fields"]


def test_public_report_is_stored_and_audited(api_client):
    res = api_client.post(
        reverse("van-reports"),
        {
            "code": "bb-mu-999",
            "location": "Abbas El Akkad St",
            "details": "White van with no code",
            "phone": "+20 111 222 3334",
        },
        format="json",
    )
    assert res.status_code == 201
    report = VanReport.objects.get(reference=res.json()["reference"])
    assert report.reported_code == "BB-MU-999"
    assert report.phone == "01112223334"
    assert report.status == VanReport.Status.NEW
    assert AuditLog.objects.filter(action="van_report.created").exists()


def test_report_validates_input(api_client):
    res = api_client.post(reverse("van-reports"), {"location": "x", "details": "short", "phone": "123"}, format="json")
    assert res.status_code == 400
    assert {"location", "details"} <= set(res.json()["error"]["details"]["fields"])


def test_report_with_bad_phone_is_refused(api_client):
    res = api_client.post(
        reverse("van-reports"),
        {"location": "Somewhere", "details": "A long enough description", "phone": "123"},
        format="json",
    )
    assert res.status_code == 400
    assert "phone" in res.json()["error"]["details"]["fields"]


def test_only_staff_can_list_and_review_reports(api_client, auth_client):
    api_client.post(
        reverse("van-reports"), {"location": "Somewhere", "details": "A long enough description"}, format="json"
    )
    assert api_client.get(reverse("van-reports")).status_code == 401

    donor_client, _ = auth_client(role="donor")
    assert donor_client.get(reverse("van-reports")).status_code == 403

    staff_client, staff = auth_client(role="staff")
    page = staff_client.get(reverse("van-reports"), {"status": "new"}).json()
    assert page["count"] == 1
    report_id = page["results"][0]["id"]
    res = staff_client.patch(
        reverse("van-report-review", args=[report_id]), {"status": "reviewed", "note": "Police informed"}, format="json"
    )
    assert res.status_code == 200
    report = VanReport.objects.get(pk=report_id)
    assert (report.status, report.reviewed_by) == ("reviewed", staff)
    assert AuditLog.objects.filter(action="van_report.reviewed", actor=staff).exists()
