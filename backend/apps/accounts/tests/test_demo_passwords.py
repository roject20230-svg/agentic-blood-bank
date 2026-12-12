"""Migration accounts/0002: the five demo logins get the simple demo password; others are untouched."""
from __future__ import annotations

import importlib

import pytest
from django.apps import apps as django_apps

pytestmark = pytest.mark.django_db


def test_demo_logins_get_123456_and_other_accounts_keep_theirs(make_user):
    from apps.accounts.models import User

    admin = make_user(role=User.Role.ADMIN, username="admin")
    other = make_user(role=User.Role.STAFF, username="sara")
    migration = importlib.import_module("apps.accounts.migrations.0002_simple_demo_passwords")
    migration.set_simple_passwords(django_apps, None)

    admin.refresh_from_db()
    other.refresh_from_db()
    assert admin.check_password("123456")
    assert not other.check_password("123456")
