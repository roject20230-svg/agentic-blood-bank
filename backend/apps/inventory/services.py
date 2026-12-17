"""Blood unit actions (FR-20…FR-23). Every change is audited; views only call these."""
from __future__ import annotations

import secrets
from datetime import date, timedelta
from typing import TYPE_CHECKING

from django.db import transaction
from django.utils import timezone

from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.services import BaseService

from .models import SHELF_LIFE_DAYS, BloodUnit

if TYPE_CHECKING:
    from apps.donors.models import Donation


class AuditAction:
    UNIT_CREATED = "unit.created"
    UNIT_RELEASED = "unit.released"
    UNIT_DISCARDED = "unit.discarded"
    UNITS_EXPIRED = "units.expired"


class InventoryService(BaseService):
    """Create, release, discard and expire blood units."""

    def create_for_donation(self, donation: Donation, *, blood_group: str, component: str = "whole") -> BloodUnit:
        """New unit in quarantine for a recorded donation; the number is U-<year>-<id>."""
        unit = BloodUnit.objects.create(
            unit_number=f"T-{secrets.token_hex(6)}",  # replaced below once the id is known
            donation=donation,
            blood_group=blood_group,
            component=component,
            volume_ml=donation.volume_ml,
            collected_on=donation.donated_on,
            expires_on=donation.donated_on + timedelta(days=SHELF_LIFE_DAYS[component]),
        )
        # The database id makes the number unique without a race; set it in the same transaction.
        unit.unit_number = f"U-{donation.donated_on.year}-{unit.pk:06d}"
        unit.save(update_fields=["unit_number"])
        self.audit(AuditAction.UNIT_CREATED, target=unit, unit_number=unit.unit_number)
        return unit

    @transaction.atomic
    def release(self, unit: BloodUnit) -> BloodUnit:
        """Quarantine -> available, after negative screening (lab, FR-24)."""
        unit = BloodUnit.objects.select_for_update().get(pk=unit.pk)
        if unit.status != BloodUnit.Status.QUARANTINE:
            raise Conflict("Only units awaiting screening can be released.", code="unit_not_in_quarantine")
        unit.status = BloodUnit.Status.AVAILABLE
        unit.save(update_fields=["status", "updated_at"])
        self.audit(AuditAction.UNIT_RELEASED, target=unit)
        return unit

    @transaction.atomic
    def discard(self, unit: BloodUnit, *, reason: str) -> BloodUnit:
        """Remove a unit from use (damaged, failed screening, ...). Reserved units are released first by the request."""
        reason = reason.strip()
        if not reason:
            raise ValidationFailed(details={"fields": {"reason": ["A reason is required."]}})
        unit = BloodUnit.objects.select_for_update().get(pk=unit.pk)
        if unit.status not in (BloodUnit.Status.QUARANTINE, BloodUnit.Status.AVAILABLE):
            raise Conflict("Only units in quarantine or available can be discarded.", code="unit_not_discardable")
        unit.status = BloodUnit.Status.DISCARDED
        unit.discard_reason = reason[:200]
        unit.save(update_fields=["status", "discard_reason", "updated_at"])
        self.audit(AuditAction.UNIT_DISCARDED, target=unit, reason=unit.discard_reason)
        from apps.ai_agents.live import trigger_agents

        trigger_agents("unit_discarded")
        return unit

    def expire_overdue(self, *, today: date) -> int:
        """Daily job (FR-21): unreserved units past their date become EXPIRED. Returns how many."""
        overdue = BloodUnit.objects.filter(
            status__in=(BloodUnit.Status.QUARANTINE, BloodUnit.Status.AVAILABLE), expires_on__lt=today
        )
        count = overdue.update(status=BloodUnit.Status.EXPIRED, updated_at=timezone.now())
        if count:
            self.audit(AuditAction.UNITS_EXPIRED, target="inventory", count=count)
        return count
