"""Account lockout: 5 wrong passwords in a row lock a real account for 15 minutes."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def _login(client, username, password):
    return client.post(
        reverse("login"), {"username": username, "password": password, "portal": "donor"}, format="json"
    )


def test_five_wrong_passwords_lock_the_account(api_client, make_user):
    user = make_user(role="donor", username="mona")
    for _ in range(5):
        assert _login(api_client, "mona", "wrong-pass-1").status_code == 401
    res = _login(api_client, "mona", TEST_PASSWORD)  # even the right password waits
    assert res.status_code == 429 and res.json()["error"]["code"] == "account_locked"
    assert AuditLog.objects.filter(action="auth.account_locked").exists()
    user.refresh_from_db()
    user.locked_until = timezone.now() - timedelta(seconds=1)
    user.save()
    assert _login(api_client, "mona", TEST_PASSWORD).status_code == 200


def test_a_good_login_resets_the_counter(api_client, make_user):
    user = make_user(role="donor", username="sara")
    for _ in range(4):
        _login(api_client, "sara", "wrong-pass-1")
    assert _login(api_client, "sara", TEST_PASSWORD).status_code == 200
    user.refresh_from_db()
    assert user.failed_logins == 0


def test_demo_accounts_are_never_locked(api_client, make_user):
    make_user(role="donor", username="donor", is_demo_account=True)
    for _ in range(7):
        _login(api_client, "donor", "wrong-pass-1")
    assert _login(api_client, "donor", TEST_PASSWORD).status_code == 200


def test_admin_can_unlock(auth_client, make_user):
    locked = make_user(role="staff", username="ali", locked_until=timezone.now() + timedelta(minutes=10))
    client, _ = auth_client(role="admin")
    res = client.patch(reverse("admin-user", args=[locked.pk]), {"unlock": True}, format="json")
    assert res.status_code == 200 and res.json()["locked_until"] is None
