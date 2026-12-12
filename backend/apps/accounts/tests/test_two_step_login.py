"""FR-01b two-step login: team accounts need a 6-digit authenticator code; donors and the
team's shared demo logins do not."""

from __future__ import annotations

import time

import pytest
from django.urls import reverse

from apps.accounts import totp
from apps.accounts.models import User
from apps.core import crypto
from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _mfa_on(settings):  # type: ignore[no-untyped-def]
    settings.TEAM_MFA_REQUIRED = True


def _password(client, username, portal="staff"):  # type: ignore[no-untyped-def]
    body = {"username": username, "password": TEST_PASSWORD, "portal": portal}
    return client.post(reverse("login"), body, format="json")


def _code(client, token, code):  # type: ignore[no-untyped-def]
    return client.post(reverse("login-mfa"), {"mfa_token": token, "code": code}, format="json")


def test_totp_matches_the_rfc_6238_test_vector():
    # RFC 6238 appendix B, SHA-1, T=59 -> 94287082 (8 digits); our 6 digits are its last 6.
    secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"  # base32 of "12345678901234567890"
    assert totp.code_at(secret, now=59) == "287082"
    assert totp.verify(secret, "287082", now=59) == 1
    assert totp.verify(secret, "287082", now=59, last_step=1) is None  # never twice


def test_first_login_sets_up_the_app_then_needs_the_code(api_client, make_user):
    make_user(role="staff", username="sara")
    first = _password(api_client, "sara").json()
    assert first["mfa"] == "setup" and "access" not in first
    assert first["otpauth_url"].startswith("otpauth://totp/") and first["secret"]

    assert _code(api_client, first["mfa_token"], "000000").status_code == 401
    res = _code(api_client, first["mfa_token"], totp.code_at(first["secret"]))
    assert res.status_code == 200 and res.json()["access"] and res.json()["user"]["username"] == "sara"
    user = User.objects.get(username="sara")
    assert user.mfa_enabled and first["secret"] not in user.mfa_secret  # stored encrypted
    assert crypto.decrypt(user.mfa_secret) == first["secret"]

    # Next login: no secret is shown again, only the code is asked.
    second = _password(api_client, "sara").json()
    assert second == {"mfa": "required", "mfa_token": second["mfa_token"]}
    assert AuditLog.objects.filter(action="auth.mfa_enabled").exists()


def test_a_code_works_only_once(api_client, make_user):
    make_user(role="admin", username="boss")
    setup = _password(api_client, "boss").json()
    code = totp.code_at(setup["secret"])
    assert _code(api_client, setup["mfa_token"], code).status_code == 200
    again = _password(api_client, "boss").json()
    res = _code(api_client, again["mfa_token"], code)
    assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_mfa_code"


def test_a_tampered_or_old_step_token_is_refused(api_client, make_user, monkeypatch):
    make_user(role="lab", username="labtech")
    setup = _password(api_client, "labtech").json()
    res = _code(api_client, setup["mfa_token"] + "x", "123456")
    assert res.status_code == 401 and res.json()["error"]["code"] == "mfa_expired"
    real_time = time.time
    monkeypatch.setattr(time, "time", lambda: real_time() + 3600)
    res = _code(api_client, setup["mfa_token"], totp.code_at(setup["secret"], now=real_time() + 3600))
    assert res.json()["error"]["code"] == "mfa_expired"


@pytest.mark.parametrize(
    "role,portal", [("staff", "staff"), ("lab", "staff"), ("admin", "staff"), ("requester", "hospital")]
)
def test_every_team_role_needs_the_code(api_client, make_user, make_hospital, role, portal):
    user = make_user(role=role)
    assert _password(api_client, user.username, portal).json()["mfa"] == "setup"


def test_donors_and_the_demo_logins_skip_it(api_client, make_user):
    make_user(role="donor", username="ali")
    assert "access" in _password(api_client, "ali", "donor").json()
    make_user(role="admin", username="admin", is_demo_account=True)
    assert "access" in _password(api_client, "admin").json()


def test_the_password_only_service_call_cannot_skip_the_code(make_user):
    from apps.accounts.services import AuthService
    from apps.core.exceptions import Forbidden

    make_user(role="staff", username="sara")
    with pytest.raises(Forbidden):
        AuthService().login(username="sara", password=TEST_PASSWORD, portal="staff")


def test_admin_can_reset_a_lost_authenticator(api_client, auth_client, make_user):
    user = make_user(role="staff", username="sara")
    setup = _password(api_client, "sara").json()
    _code(api_client, setup["mfa_token"], totp.code_at(setup["secret"]))
    admin, _ = auth_client("admin")
    res = admin.patch(reverse("admin-user", kwargs={"pk": user.pk}), {"reset_mfa": True}, format="json")
    assert res.status_code == 200 and res.json()["mfa_enabled"] is False
    assert _password(api_client, "sara").json()["mfa"] == "setup"
    assert AuditLog.objects.filter(action="user.mfa_reset").exists()
