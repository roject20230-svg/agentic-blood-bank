"""Tests for role-based permissions (FR-02): each role reaches exactly what it should."""
from __future__ import annotations

import pytest
from django.contrib.auth.models import AnonymousUser
from rest_framework.test import APIRequestFactory

from apps.accounts.permissions import (
    HasJobsToken,
    IsAdmin,
    IsAuthenticatedUser,
    IsDonor,
    IsLab,
    IsPublic,
    IsRequester,
    IsStaff,
)

pytestmark = pytest.mark.django_db

ROLES = ["admin", "staff", "lab", "requester", "donor"]

# permission -> roles that must pass. Everyone else must be refused.
EXPECTED = {
    IsAdmin: {"admin"},
    IsStaff: {"admin", "staff"},
    IsLab: {"admin", "lab"},
    IsRequester: {"admin", "requester"},
    IsDonor: {"donor"},
    IsAuthenticatedUser: set(ROLES),
}


def _request(user=None, **headers):
    request = APIRequestFactory().get("/", **headers)
    request.user = user or AnonymousUser()
    return request


@pytest.mark.parametrize("permission", list(EXPECTED))
@pytest.mark.parametrize("role", ROLES)
def test_role_matrix(make_user, make_donor, permission, role):
    # A donor account is only complete with its donor profile (S-10…S-12).
    user = make_donor().user if role == "donor" else make_user(role=role)
    allowed = permission().has_permission(_request(user), None)
    assert allowed is (role in EXPECTED[permission])


@pytest.mark.parametrize("permission", list(EXPECTED))
def test_anonymous_is_refused_everywhere_except_public(permission):
    assert permission().has_permission(_request(), None) is False


def test_public_allows_anonymous():
    assert IsPublic().has_permission(_request(), None) is True


def test_superuser_passes_role_checks_but_not_donor_only_screens(make_user):
    root = make_user(role="donor", is_superuser=True)
    assert IsStaff().has_permission(_request(root), None) is True
    # Donor screens show one donor's own data: without a donor profile there is nothing to show.
    assert IsDonor().has_permission(_request(root), None) is False


def test_donor_role_without_profile_is_refused(make_user):
    assert IsDonor().has_permission(_request(make_user(role="donor")), None) is False


def test_inactive_user_is_refused(make_user):
    user = make_user(role="staff", is_active=False)
    assert IsStaff().has_permission(_request(user), None) is False


def test_jobs_token(settings):
    settings.JOBS_TOKEN = "s3cret"
    assert HasJobsToken().has_permission(_request(HTTP_X_JOBS_TOKEN="s3cret"), None) is True
    assert HasJobsToken().has_permission(_request(HTTP_X_JOBS_TOKEN="nope"), None) is False
    settings.JOBS_TOKEN = ""
    assert HasJobsToken().has_permission(_request(HTTP_X_JOBS_TOKEN=""), None) is False
