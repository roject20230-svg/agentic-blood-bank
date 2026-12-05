"""Tests for GET /api/compatibility/ (public red-cell table for the home page widget)."""
from __future__ import annotations

import pytest
from django.urls import reverse

from apps.core.compatibility import GROUPS, compatible_donor_groups

pytestmark = pytest.mark.django_db


def test_compatibility_table_is_public_and_cacheable(api_client):
    res = api_client.get(reverse("compatibility"))
    assert res.status_code == 200
    assert "max-age=86400" in res["Cache-Control"]
    body = res.json()
    assert body["groups"] == list(GROUPS)


def test_receive_from_matches_the_rule_used_by_inventory(api_client):
    body = api_client.get(reverse("compatibility")).json()
    for group in GROUPS:
        assert sorted(body["receive_from"][group]) == sorted(compatible_donor_groups(group, "rbc"))


def test_give_to_is_the_inverse_of_receive_from(api_client):
    body = api_client.get(reverse("compatibility")).json()
    assert sorted(body["give_to"]["O-"]) == sorted(GROUPS)  # universal red-cell donor
    assert body["give_to"]["AB+"] == ["AB+"]
    for donor, recipients in body["give_to"].items():
        for recipient in GROUPS:
            assert (recipient in recipients) == (donor in body["receive_from"][recipient])
