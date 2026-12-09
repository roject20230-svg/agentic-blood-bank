"""Tests for the password reset flow (S-05): no account enumeration, one-time links, logout everywhere."""
from __future__ import annotations

import re

import pytest
from django.core import mail
from django.urls import reverse

from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def request_reset(client, email):
    return client.post(reverse("password-reset"), {"email": email}, format="json")


def link_parts(message: str) -> tuple[str, str, str]:
    match = re.search(r"http://[^/]+/(en|ar)/reset-password\?uid=([^&\s]+)&token=(\S+)", message)
    assert match, message
    return match.group(1), match.group(2), match.group(3)


def test_unknown_email_gets_the_same_answer_and_no_mail(api_client):
    res = request_reset(api_client, "nobody@example.com")
    assert res.status_code == 204
    assert mail.outbox == []


def test_reset_email_link_in_users_language_and_confirm_sets_password(api_client, make_user):
    user = make_user(email="sara@example.com", preferred_language="en")
    assert request_reset(api_client, "SARA@example.com").status_code == 204
    assert len(mail.outbox) == 1
    lang, uid, token = link_parts(mail.outbox[0].body)
    assert lang == "en"

    res = api_client.post(
        reverse("password-reset-confirm"), {"uid": uid, "token": token, "password": "Brand-new-pass-77"}, format="json"
    )
    assert res.status_code == 204
    user.refresh_from_db()
    assert user.check_password("Brand-new-pass-77")
    assert AuditLog.objects.filter(action="auth.password_reset_done", actor=user).exists()

    # The link works once only.
    again = api_client.post(
        reverse("password-reset-confirm"), {"uid": uid, "token": token, "password": "Another-pass-88"}, format="json"
    )
    assert again.status_code == 400
    assert again.json()["error"]["code"] == "invalid_reset_link"


def test_reset_logs_out_existing_sessions(api_client, make_user):
    make_user(username="sara", email="sara@example.com")
    refresh = api_client.post(
        reverse("login"), {"username": "sara", "password": TEST_PASSWORD, "portal": "donor"}, format="json"
    ).json()["refresh"]
    request_reset(api_client, "sara@example.com")
    _, uid, token = link_parts(mail.outbox[0].body)
    api_client.post(
        reverse("password-reset-confirm"), {"uid": uid, "token": token, "password": "Brand-new-pass-77"}, format="json"
    )
    assert api_client.post(reverse("token-refresh"), {"refresh": refresh}, format="json").status_code == 401


def test_weak_new_password_is_refused(api_client, make_user):
    make_user(email="sara@example.com")
    request_reset(api_client, "sara@example.com")
    _, uid, token = link_parts(mail.outbox[0].body)
    body = {"uid": uid, "token": token, "password": "123"}
    res = api_client.post(reverse("password-reset-confirm"), body, format="json")
    assert res.status_code == 400
    assert "password" in res.json()["error"]["details"]["fields"]


def test_garbage_link_is_refused(api_client):
    res = api_client.post(
        reverse("password-reset-confirm"), {"uid": "xx", "token": "yy", "password": "Brand-new-pass-77"}, format="json"
    )
    assert res.status_code == 400
    assert res.json()["error"]["code"] == "invalid_reset_link"


def test_mail_failure_still_answers_204_so_accounts_cannot_be_discovered(api_client, make_user, monkeypatch):
    make_user(email="sara@example.com")

    def broken_send_mail(*args, **kwargs):
        raise OSError("SMTP down")

    monkeypatch.setattr("apps.accounts.services.send_mail", broken_send_mail)
    assert request_reset(api_client, "sara@example.com").status_code == 204
