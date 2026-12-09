"""Unit tests for AuthService and ProfileService, called directly without HTTP."""
from __future__ import annotations

import pytest

from apps.accounts.services import AuthService, InvalidCredentials, InvalidToken, ProfileService
from apps.core.exceptions import Forbidden
from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db


def test_login_returns_pair_for_valid_credentials(make_user):
    user = make_user(username="sara")
    pair = AuthService().login(username="sara", password=TEST_PASSWORD, portal="donor")
    assert pair.user == user
    assert pair.access and pair.refresh


def test_login_raises_for_unknown_user():
    with pytest.raises(InvalidCredentials):
        AuthService().login(username="ghost", password="x", portal="donor")


def test_refresh_raises_for_invalid_token():
    with pytest.raises(InvalidToken):
        AuthService().refresh(refresh_token="garbage")


def test_refresh_refuses_disabled_user(make_user):
    user = make_user(username="sara")
    pair = AuthService().login(username="sara", password=TEST_PASSWORD, portal="donor")
    user.is_active = False
    user.save()
    with pytest.raises(InvalidToken):
        AuthService().refresh(refresh_token=pair.refresh)


def test_profile_update_changes_only_changed_fields(make_user):
    user = make_user(first_name="Ali")
    ProfileService(actor=user).update(user, {"first_name": "Ali", "last_name": "Hassan"})
    user.refresh_from_db()
    assert user.last_name == "Hassan"
    assert AuditLog.objects.get().details == {"fields": ["last_name"]}


def test_profile_update_without_changes_writes_no_audit(make_user):
    user = make_user(first_name="Ali")
    ProfileService(actor=user).update(user, {"first_name": "Ali"})
    assert not AuditLog.objects.exists()


def test_profile_update_refuses_other_users(make_user):
    me, other = make_user(), make_user()
    with pytest.raises(Forbidden):
        ProfileService(actor=me).update(other, {"first_name": "X"})


def test_profile_update_refuses_protected_fields(make_user):
    user = make_user()
    with pytest.raises(Forbidden, match="role"):
        ProfileService(actor=user).update(user, {"role": "admin"})
