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
TEST_FIELD_KEY = "dGVzdC1vbmx5LWtleS10ZXN0LW9ubHkta2V5LTMyYnk="  # noqa: S105 — test-only Fernet key


@pytest.fixture(autouse=True)
def _fast_test_settings(settings: SettingsWrapper) -> None:
    """Fast password hasher (real ones are slow on purpose), known jobs token and encryption key.

    Note: environment variables such as DJANGO_DEBUG must be set before pytest starts
    (CI and docker-compose do it), because pytest-django loads settings before this file.
    """
    from apps.core import crypto

    settings.PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]
    settings.JOBS_TOKEN = JOBS_TOKEN
    # pytest-django runs with DEBUG=False, where the dev-only derived key is refused:
    # use a fixed test key so results never depend on test order.
    settings.FIELD_ENCRYPTION_KEY = TEST_FIELD_KEY
    crypto._key.cache_clear()
    # Most tests log team accounts in with a password only; the two-step login has its own
    # tests (apps/accounts/tests/test_two_step_login.py), which switch it back on.
    settings.TEAM_MFA_REQUIRED = False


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


@pytest.fixture
def make_donor(make_user: Callable[..., User]) -> Callable[..., object]:
    """Factory: `make_donor(blood_group="O-", last_donation=date(...))` creates a consenting donor."""
    from datetime import date

    from django.utils import timezone

    from apps.core import crypto
    from apps.donors.models import Donation, Donor

    counter = {"n": 0}

    def _make(
        blood_group: str = "O-",
        *,
        last_donation: date | None = None,
        consent: bool = True,
        language: str = "ar",
        channel: str = "whatsapp",
        governorate: str = "cairo",
    ) -> Donor:
        counter["n"] += 1
        n = counter["n"]
        user = make_user(role="donor", username=f"d{n}", first_name=f"Donor{n}", preferred_language=language)
        national_id = f"299010112{n:05d}"
        donor = Donor.objects.create(
            user=user,
            donor_code=f"D-{10000 + n}",
            national_id_encrypted=crypto.encrypt(national_id),
            national_id_hash=crypto.lookup_hash(national_id),
            national_id_last4=national_id[-4:],
            birth_date=date(1999, 1, 1),
            sex="male",
            governorate=governorate,
            blood_group=blood_group,
            channel=channel,
            consent_messages=consent,
            consent_updated_at=timezone.now() if consent else None,
            verified_at=timezone.now(),
        )
        if last_donation:
            Donation.objects.create(donor=donor, donated_on=last_donation, place_label="Centre")
        return donor

    return _make


@pytest.fixture
def make_blood_unit(db: None) -> Callable[..., object]:
    """Factory: `make_blood_unit("A+", component="rbc", expires_in=10, status="available")`."""
    from datetime import timedelta

    from django.utils import timezone

    from apps.inventory.models import BloodUnit

    counter = {"n": 0}

    def _make(
        blood_group: str = "O-", *, component: str = "rbc", expires_in: int = 20, status: str = "available"
    ) -> BloodUnit:
        counter["n"] += 1
        today = timezone.localdate()
        return BloodUnit.objects.create(
            unit_number=f"U-TEST-{counter['n']:05d}",
            blood_group=blood_group,
            component=component,
            collected_on=today - timedelta(days=5),
            expires_on=today + timedelta(days=expires_in),
            status=status,
            discard_reason="test" if status == "discarded" else "",
        )

    return _make


@pytest.fixture
def make_hospital(db: None) -> Callable[..., object]:
    """Factory for hospitals: `make_hospital("kasr-alainy")`."""
    from apps.blood_requests.models import Hospital

    def _make(slug: str = "kasr-alainy") -> Hospital:
        return Hospital.objects.get_or_create(slug=slug, defaults={"name_en": slug.title(), "name_ar": "مستشفى"})[0]

    return _make
