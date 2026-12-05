"""Read-only queries for the core app (audit trail, health).

Why it exists: views and services read through selectors so query logic
(filters, ordering, `select_related`) lives in one place and stays testable.
"""
from __future__ import annotations

from django.db import DatabaseError, connection
from django.db.models import QuerySet

from .models import AuditLog


def audit_log_list(*, action: str | None = None, actor_id: int | None = None) -> QuerySet[AuditLog]:
    """Return audit rows, newest first, optionally filtered.

    Args:
        action: exact action name, e.g. `"auth.login"`.
        actor_id: only rows written by this user.

    Returns:
        A lazy queryset with the actor pre-loaded (avoids N+1 in admin lists).
    """
    qs = AuditLog.objects.select_related("actor").order_by("-created_at")
    if action:
        qs = qs.filter(action=action)
    if actor_id is not None:
        qs = qs.filter(actor_id=actor_id)
    return qs


def database_is_up() -> bool:
    """Run `SELECT 1` and report whether the database answered."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        return False
    return True
