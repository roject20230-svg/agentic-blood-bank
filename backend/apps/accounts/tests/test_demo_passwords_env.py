"""Demo passwords come from DEMO_PASSWORDS_JSON (never from the repo); without it nothing changes."""
from __future__ import annotations

import importlib
import json

import pytest
from django.apps import apps as django_apps
from django.urls import reverse

from apps.accounts.demo_passwords import ENV_VAR, apply_demo_passwords
from apps.accounts.models import User

pytestmark = pytest.mark.django_db

# Test-only values, generated for this test; not used anywhere else.
NEW = {"admin": "test-admin-pw-x9", "staff": "test-staff-pw-x9"}


def test_with_the_variable_demo_passwords_change(make_user, monkeypatch):
    admin = make_user(role=User.Role.ADMIN, username="admin", is_demo_account=True)
    staff = make_user(role=User.Role.STAFF, username="staff", is_demo_account=True)
    lab = make_user(role=User.Role.LAB, username="lab", is_demo_account=True)
    monkeypatch.setenv(ENV_VAR, json.dumps(NEW))
    assert apply_demo_passwords(User) == 2
    for user, pw in ((admin, NEW["admin"]), (staff, NEW["staff"])):
        user.refresh_from_db()
        assert user.check_password(pw)
    lab.refresh_from_db()
    assert not lab.check_password(NEW["admin"])  # not in the JSON: unchanged


def test_without_the_variable_nothing_changes(make_user, monkeypatch):
    admin = make_user(role=User.Role.ADMIN, username="admin", is_demo_account=True)
    before = admin.password
    monkeypatch.delenv(ENV_VAR, raising=False)
    assert apply_demo_passwords(User) == 0
    admin.refresh_from_db()
    assert admin.password == before


def test_invalid_json_or_real_accounts_are_never_touched(make_user, monkeypatch):
    real = make_user(role=User.Role.ADMIN, username="admin")  # same username, not a demo account
    before = real.password
    monkeypatch.setenv(ENV_VAR, "not json")
    assert apply_demo_passwords(User) == 0
    monkeypatch.setenv(ENV_VAR, json.dumps(NEW))
    assert apply_demo_passwords(User) == 0
    real.refresh_from_db()
    assert real.password == before


def test_migration_uses_the_variable(make_user, monkeypatch):
    admin = make_user(role=User.Role.ADMIN, username="admin", is_demo_account=True)
    monkeypatch.setenv(ENV_VAR, json.dumps(NEW))
    importlib.import_module("apps.accounts.migrations.0005_demo_passwords_from_env").forwards(django_apps, None)
    admin.refresh_from_db()
    assert admin.check_password(NEW["admin"])


def test_migrate_job_applies_them_and_never_returns_a_value(api_client, make_user, monkeypatch):
    make_user(role=User.Role.ADMIN, username="admin", is_demo_account=True)
    monkeypatch.setenv(ENV_VAR, json.dumps(NEW))
    res = api_client.post(reverse("jobs-migrate"), HTTP_X_JOBS_TOKEN="test-token")
    assert res.status_code == 200
    assert res.json()["demo_passwords_set"] == 1
    assert NEW["admin"] not in res.content.decode()
