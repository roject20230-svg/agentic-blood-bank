"""Demo passwords can be changed from a Vercel variable (DEMO_PASSWORDS_JSON), never from the repo."""
from __future__ import annotations

import json

import pytest

from apps.accounts.demo_passwords import apply_demo_passwords
from apps.accounts.models import User

pytestmark = pytest.mark.django_db
NEW = "Strong-demo-pass-2027"


def test_sets_only_demo_accounts_and_is_idempotent():
    admin = User.objects.create_user("admin", "", "123456", role="admin", is_demo_account=True)
    real = User.objects.create_user("staff", "", "123456", role="staff", is_demo_account=False)
    raw = json.dumps({"admin": NEW, "staff": NEW})
    assert apply_demo_passwords(raw) == 1
    admin.refresh_from_db()
    real.refresh_from_db()
    assert admin.check_password(NEW)
    assert real.check_password("123456")  # a real account is never touched
    assert apply_demo_passwords(raw) == 0  # already set


@pytest.mark.parametrize("raw", ["", "not json", "[]", json.dumps({"admin": "short"}), json.dumps({"root": NEW})])
def test_missing_or_bad_values_change_nothing(raw):
    User.objects.create_user("admin", "", "123456", role="admin", is_demo_account=True)
    assert apply_demo_passwords(raw) == 0
    assert User.objects.get(username="admin").check_password("123456")
