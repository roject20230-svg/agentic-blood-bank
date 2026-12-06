"""Blood units: stock computed from units, discard rules, FEFO suggestions, staff endpoints."""

from __future__ import annotations

import pytest
from django.db import IntegrityError
from django.urls import reverse
from django.utils import timezone

from apps.core.models import AuditLog
from apps.inventory.models import BloodUnit
from apps.inventory.selectors import blood_needs, stock_summary, suggested_units
from apps.inventory.thresholds import stock_status

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(("units", "status"), [(0, "critical"), (9, "critical"), (10, "low"), (24, "low"), (25, "ok")])
def test_status_thresholds(units, status):
    assert stock_status(units) == status


def test_stock_counts_only_available_units(make_blood_unit):
    for _ in range(12):
        make_blood_unit("B-")
    make_blood_unit("B-", status="quarantine")
    make_blood_unit("B-", status="discarded")
    row = next(r for r in stock_summary() if r["blood_group"] == "B-")
    assert (row["available"], row["status"]) == (12, "low")
    assert len(stock_summary()) == 8  # every group is always listed


def test_public_needs_most_urgent_first(api_client, make_blood_unit):
    for _ in range(30):
        for group in ("O+", "A+", "B+", "AB+", "A-", "AB-"):
            make_blood_unit(group)
    for _ in range(12):
        make_blood_unit("B-")
    assert blood_needs() == [{"blood_group": "O-", "status": "critical"}, {"blood_group": "B-", "status": "low"}]
    assert api_client.get(reverse("stock-needs")).json()[0] == {"group": "O-", "status": "critical"}


def test_fefo_exact_group_first_then_compatible(make_blood_unit):
    late_exact = make_blood_unit("A+", expires_in=30)
    early_exact = make_blood_unit("A+", expires_in=3)
    universal = make_blood_unit("O-", expires_in=1)
    make_blood_unit("B+")  # incompatible
    make_blood_unit("A+", component="plasma")  # wrong component
    make_blood_unit("A+", expires_in=-1)  # expired
    result = suggested_units(blood_group="A+", component="rbc", count=2, today=timezone.localdate())
    assert result == [early_exact, late_exact, universal]


def test_discard_requires_reason_and_is_audited(auth_client, make_blood_unit):
    unit = make_blood_unit()
    client, staff = auth_client(role="staff")
    url = reverse("unit-discard", args=[unit.pk])
    assert client.post(url, {"reason": ""}, format="json").status_code == 400
    res = client.post(url, {"reason": "Bag damaged"}, format="json")
    assert res.status_code == 200 and res.json()["status"] == "discarded"
    assert AuditLog.objects.filter(action="unit.discarded", actor=staff).exists()
    assert client.post(url, {"reason": "again"}, format="json").status_code == 409


def test_database_refuses_reserved_unit_without_request(make_blood_unit):
    with pytest.raises(IntegrityError):
        make_blood_unit(status="reserved")


def test_unit_list_filters_and_permissions(auth_client, make_blood_unit):
    make_blood_unit("A+", expires_in=2)
    make_blood_unit("O+", expires_in=30)
    client, _ = auth_client(role="staff")
    page = client.get(reverse("units"), {"expiring_within": 3}).json()
    assert page["count"] == 1 and page["results"][0]["blood_group"] == "A+"
    assert client.get(reverse("units"), {"blood_group": "O+"}).json()["count"] == 1
    assert client.get(reverse("stock-summary")).status_code == 200
    lab_client, _ = auth_client(role="lab")
    assert lab_client.get(reverse("units")).status_code == 403


def test_expired_units_cannot_be_suggested(make_blood_unit):
    make_blood_unit("O-", expires_in=-2)
    assert suggested_units(blood_group="O-", component="rbc", count=1, today=timezone.localdate()) == []
    assert BloodUnit.objects.count() == 1
