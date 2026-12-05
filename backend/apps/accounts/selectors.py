"""Read-only queries about user accounts.

Why it exists: keeps "how do we find users" out of views and services, so the
same filters are reused by dashboards, admin endpoints and tests.
"""
from __future__ import annotations

from django.db.models import QuerySet

from apps.core.exceptions import NotFound

from .models import User


def user_get(*, user_id: int) -> User:
    """Return one active user by id.

    Raises:
        NotFound: no active user has that id.
    """
    user = User.objects.filter(pk=user_id, is_active=True).first()
    if user is None:
        raise NotFound("User not found.")
    return user


def user_list_by_role(*, role: str) -> QuerySet[User]:
    """Return active users with the given role, sorted by name.

    Args:
        role: a `User.Role` value.
    """
    return User.objects.filter(role=role, is_active=True).order_by("first_name", "last_name", "username")
