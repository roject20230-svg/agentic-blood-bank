"""Base service class and the audit-log writer shared by every app.

Why it exists: business logic lives in service classes (not views, not
serializers). They all need to know *who* is acting and to leave an audit
trail, so that plumbing is written once here.
"""
from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django.db import models

from .models import AuditLog

if TYPE_CHECKING:
    from apps.accounts.models import User

# AuditLog.target is a short label; longer values are cut so a write never fails.
_TARGET_MAX_LENGTH = AuditLog._meta.get_field("target").max_length or 120


class AuditService:
    """Writes rows to the append-only audit log (FR-05).

    Stateless: call the class methods directly, e.g.
    `AuditService.record(actor=user, action="auth.login")`.
    """

    @staticmethod
    def describe_target(target: models.Model | str | None) -> str:
        """Turn a model instance or text into a short, stable label.

        Args:
            target: a saved model instance (becomes `"app.Model:pk"`), a string, or None.

        Returns:
            A label no longer than the `target` column.
        """
        if target is None:
            return ""
        if isinstance(target, models.Model):
            label = f"{target._meta.label}:{target.pk}"
        else:
            label = str(target)
        return label[:_TARGET_MAX_LENGTH]

    @classmethod
    def record(
        cls,
        *,
        action: str,
        actor: User | None = None,
        target: models.Model | str | None = None,
        details: dict[str, Any] | None = None,
    ) -> AuditLog:
        """Append one audit row.

        Args:
            action: dotted verb such as `"auth.login"` or `"donor.created"`.
            actor: the user who acted; None for anonymous/system actions.
            target: what was acted on (instance or label).
            details: small JSON-safe dict. Never put secrets or national IDs here.

        Returns:
            The saved AuditLog row.
        """
        real_actor = actor if actor is not None and actor.is_authenticated else None
        return AuditLog.objects.create(
            actor=real_actor,
            action=action,
            target=cls.describe_target(target),
            details=details or {},
        )


class BaseService:
    """Parent of every business service.

    A service is created per use-case call with the acting user, then its
    methods do the work inside `transaction.atomic()` when they write more than
    one row. Services raise `apps.core.exceptions.ServiceError` subclasses and
    return plain Python objects, never HTTP responses.

    Args:
        actor: the logged-in user performing the action, or None for anonymous/system.
    """

    def __init__(self, actor: User | None = None) -> None:
        self.actor = actor

    def audit(self, action: str, target: models.Model | str | None = None, **details: Any) -> AuditLog:
        """Record an audit row attributed to this service's actor."""
        return AuditService.record(action=action, actor=self.actor, target=target, details=details)
