"""Shared pytest setup and fixtures for every app's tests.

Why it exists: tests need users of each role and logged-in API clients over
and over; defining them once keeps each test short and readable.
"""
from __future__ import annotations

from collections.abc import Callable, Iterator
from typing import TYPE_CHECKING

import pytest

if TYPE_CHECKING:  # imported lazily below: Django is not set up when this file loads
    from pytest_django.fixtures import SettingsWrapper
    from rest_framework.test import APIClient

    from apps.accounts.models import User

TEST_PASSWORD = "Str0ng-test-pass!"  # noqa: S105 — test-only value
JOBS_TOKEN = "test-token"  # noqa: S105 — test-only value


@pytest.fixture(autouse=True)
def _fast_test_settings(settings: SettingsWrapper) -> None:
    """Use a fast password hasher (real ones are slow on purpose) and a known jobs token.

    Note: environment variables such as DJANGO_DEBUG must be set before pytest starts
    (CI and docker-compose do it), because pytest-django loads settings before this file.
    """
    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    settings.JOBS_TOKEN = JOBS_TOKEN


@pytest.fixture(autouse=True)
def _clear_cache() -> Iterator[None]:
    """Reset the cache so rate-limit counters from one test never leak into the next."""
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api_client() -> APIClient:
    """An anonymous DRF test client."""
    from rest_framework.test import APIClient

    return APIClient()


@pytest.fixture
def make_user(db: None) -> Callable[..., User]:
    """Factory: `make_user(role="staff", username="sara")` creates a user with TEST_PASSWORD."""
    from apps.accounts.models import User

    counter = {"n": 0}

    def _make(role: str = User.Role.DONOR, **fields: object) -> User:
        counter["n"] += 1
        fields.setdefault("username", f"{role}{counter['n']}")
        return User.objects.create_user(password=TEST_PASSWORD, role=role, **fields)

    return _make


@pytest.fixture
def auth_client(api_client: APIClient, make_user: Callable[..., User]) -> Callable[..., tuple[APIClient, User]]:
    """Factory: `auth_client(role="lab")` returns `(client, user)` already logged in with JWT."""
    from rest_framework_simplejwt.tokens import RefreshToken

    def _login(role: str = "donor", **fields: object) -> tuple[APIClient, User]:
        user = make_user(role=role, **fields)
        access = RefreshToken.for_user(user).access_token
        api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")
        return api_client, user

    return _login
