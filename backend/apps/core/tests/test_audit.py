"""Tests for the audit trail: AuditService, BaseService.audit and the append-only model (FR-05)."""
from __future__ import annotations

import pytest
from django.contrib.auth.models import AnonymousUser

from apps.core.models import AuditLog
from apps.core.selectors import audit_log_list
from apps.core.services import AuditService, BaseService

pytestmark = pytest.mark.django_db


def test_record_saves_actor_action_target_and_details(make_user):
    user = make_user(role="staff")
    row = AuditService.record(action="unit.discarded", actor=user, target=user, details={"reason": "expired"})

    assert row.actor == user
    assert row.action == "unit.discarded"
    assert row.target == f"accounts.User:{user.pk}"
    assert row.details == {"reason": "expired"}


def test_record_treats_anonymous_actor_as_none():
    row = AuditService.record(action="public.check", actor=AnonymousUser())  # type: ignore[arg-type]
    assert row.actor is None


def test_long_target_is_truncated_instead_of_failing():
    row = AuditService.record(action="x", target="t" * 500)
    assert len(row.target) == 120


def test_base_service_audits_as_its_actor(make_user):
    user = make_user()
    BaseService(actor=user).audit("thing.done", target="thing:1", count=2)

    row = AuditLog.objects.get()
    assert (row.actor, row.action, row.details) == (user, "thing.done", {"count": 2})


def test_audit_rows_cannot_be_changed_or_deleted():
    row = AuditService.record(action="x")
    row.action = "tampered"
    with pytest.raises(ValueError, match="append-only"):
        row.save()
    with pytest.raises(ValueError, match="cannot be deleted"):
        row.delete()
    assert AuditLog.objects.get().action == "x"


def test_audit_log_list_filters_by_action_and_actor(make_user):
    alice, bob = make_user(), make_user()
    AuditService.record(action="a", actor=alice)
    AuditService.record(action="b", actor=alice)
    AuditService.record(action="a", actor=bob)

    assert audit_log_list(action="a").count() == 2
    assert audit_log_list(actor_id=alice.pk).count() == 2
    assert audit_log_list(action="a", actor_id=bob.pk).count() == 1
