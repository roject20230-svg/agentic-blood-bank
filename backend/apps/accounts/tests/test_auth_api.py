"""Tests for JWT login, refresh (rotation + blacklist) and logout endpoints (FR-01)."""
from __future__ import annotations

import pytest
from django.urls import reverse

from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def _login(client, username, password=TEST_PASSWORD, portal=None):
    """Log in through the account's own portal unless another one is given."""
    from apps.accounts.models import User

    if portal is None:
        user = User.objects.filter(username=username).first()
        role = user.role if user else "donor"
        portal = {"donor": "donor", "requester": "hospital"}.get(role, "staff")
    body = {"username": username, "password": password, "portal": portal}
    return client.post(reverse("login"), body, format="json")


def test_login_returns_tokens_and_profile_and_is_audited(api_client, make_user):
    user = make_user(role="staff", username="sara")
    res = _login(api_client, "sara")

    assert res.status_code == 200
    body = res.json()
    assert body["access"] and body["refresh"]
    assert body["user"]["role"] == "staff"
    assert AuditLog.objects.filter(action="auth.login", actor=user).exists()
    user.refresh_from_db()
    assert user.last_login is not None


def test_wrong_password_gets_standard_401_and_failed_attempt_is_audited(api_client, make_user):
    make_user(username="sara")
    res = _login(api_client, "sara", "wrong-password")

    assert res.status_code == 401
    assert res.json()["error"]["code"] == "invalid_credentials"
    assert AuditLog.objects.filter(action="auth.login_failed", target="sara").exists()


def test_inactive_user_cannot_log_in(api_client, make_user):
    make_user(username="old", is_active=False)
    assert _login(api_client, "old").status_code == 401


def test_login_validates_input(api_client):
    res = api_client.post(reverse("login"), {}, format="json")
    assert res.status_code == 400
    assert set(res.json()["error"]["details"]["fields"]) == {"username", "password", "portal"}


def test_login_is_rate_limited(api_client, make_user, settings):
    make_user(username="sara")
    for _ in range(10):
        _login(api_client, "sara", "wrong")
    res = _login(api_client, "sara")
    assert res.status_code == 429
    assert res.json()["error"]["code"] == "throttled"


def test_refresh_rotates_and_old_refresh_token_stops_working(api_client, make_user):
    make_user(username="sara")
    old = _login(api_client, "sara").json()["refresh"]

    res = api_client.post(reverse("token-refresh"), {"refresh": old}, format="json")
    assert res.status_code == 200
    assert res.json()["refresh"] != old

    again = api_client.post(reverse("token-refresh"), {"refresh": old}, format="json")
    assert again.status_code == 401
    assert again.json()["error"]["code"] == "token_not_valid"


def test_refresh_rejects_garbage(api_client):
    res = api_client.post(reverse("token-refresh"), {"refresh": "not-a-token"}, format="json")
    assert res.status_code == 401


def test_logout_blacklists_refresh_token(api_client, make_user):
    make_user(username="sara")
    tokens = _login(api_client, "sara").json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    res = api_client.post(reverse("logout"), {"refresh": tokens["refresh"]}, format="json")
    assert res.status_code == 204
    assert AuditLog.objects.filter(action="auth.logout").exists()

    api_client.credentials()
    after = api_client.post(reverse("token-refresh"), {"refresh": tokens["refresh"]}, format="json")
    assert after.status_code == 401


def test_logout_twice_is_harmless(api_client, make_user):
    make_user(username="sara")
    tokens = _login(api_client, "sara").json()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
    for _ in range(2):
        assert api_client.post(reverse("logout"), {"refresh": tokens["refresh"]}, format="json").status_code == 204


def test_logout_requires_login(api_client):
    res = api_client.post(reverse("logout"), {"refresh": "x"}, format="json")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "not_authenticated"


def test_cannot_log_out_someone_elses_session(api_client, make_user, auth_client):
    make_user(username="victim")
    victim_refresh = _login(api_client, "victim").json()["refresh"]
    client, _attacker = auth_client(role="donor")

    res = client.post(reverse("logout"), {"refresh": victim_refresh}, format="json")
    assert res.status_code == 403


def test_refresh_has_its_own_rate_limit_so_busy_sessions_survive(api_client, make_user):
    make_user(username="sara")
    refresh = _login(api_client, "sara").json()["refresh"]
    for _ in range(15):  # more than the 10/min login limit
        res = api_client.post(reverse("token-refresh"), {"refresh": refresh}, format="json")
        assert res.status_code == 200
        refresh = res.json()["refresh"]


def test_admin_tab_lets_only_administrators_in(api_client, make_user):
    """FR-02: the Admin tab is for administrators; other team roles get the neutral 401."""
    make_user(role="admin", username="boss")
    make_user(role="staff", username="nurse")
    ok = _login(api_client, "boss", portal="admin")
    assert ok.status_code == 200
    assert "mfa" in ok.json() or ok.json()["user"]["role"] == "admin"
    assert _login(api_client, "nurse", portal="admin").status_code == 401
    # Admins can still use the medical team tab.
    assert _login(api_client, "boss", portal="staff").status_code == 200
