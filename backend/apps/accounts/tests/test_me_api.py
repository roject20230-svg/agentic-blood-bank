"""Tests for GET/PATCH /api/me/ (FR-03)."""
from __future__ import annotations

import pytest
from django.urls import reverse

from apps.core.models import AuditLog

pytestmark = pytest.mark.django_db


def test_me_requires_login(api_client):
    res = api_client.get(reverse("me"))
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "not_authenticated"


def test_me_returns_own_profile(auth_client):
    client, user = auth_client(role="lab", first_name="Mona")
    body = client.get(reverse("me")).json()
    assert body["id"] == user.pk
    assert body["role"] == "lab"
    assert body["first_name"] == "Mona"


def test_patch_updates_editable_fields_and_audits_field_names_only(auth_client):
    client, user = auth_client(role="donor")
    res = client.patch(reverse("me"), {"phone": "+201000000000", "preferred_language": "en"}, format="json")

    assert res.status_code == 200
    assert res.json()["preferred_language"] == "en"
    row = AuditLog.objects.get(action="account.profile_updated")
    assert sorted(row.details["fields"]) == ["phone", "preferred_language"]
    assert "+201000000000" not in str(row.details)


def test_patch_cannot_change_role_or_username(auth_client):
    client, user = auth_client(role="donor")
    client.patch(reverse("me"), {"role": "admin", "username": "root"}, format="json")
    user.refresh_from_db()
    assert user.role == "donor"
    assert user.username != "root"


def test_patch_validates_input(auth_client):
    client, _ = auth_client()
    res = client.patch(reverse("me"), {"preferred_language": "fr"}, format="json")
    assert res.status_code == 400
    assert "preferred_language" in res.json()["error"]["details"]["fields"]
