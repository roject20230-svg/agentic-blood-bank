"""Tests for stock status thresholds and GET /api/stock/needs/."""
from __future__ import annotations

import pytest
from django.urls import reverse

from apps.inventory.models import StockLevel

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(("units", "status"), [(0, "critical"), (9, "critical"), (10, "low"), (24, "low"), (25, "ok")])
def test_status_thresholds(units, status):
    assert StockLevel(blood_group="O-", units_available=units).status == status


def test_needs_lists_only_low_and_critical_most_urgent_first(api_client):
    for group, units in {"O-": 6, "B-": 14, "O+": 80}.items():
        StockLevel.objects.create(blood_group=group, units_available=units)
    assert api_client.get(reverse("stock-needs")).json() == [
        {"group": "O-", "status": "critical"},
        {"group": "B-", "status": "low"},
    ]
