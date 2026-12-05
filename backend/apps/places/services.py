"""Business actions for places: report/review vans (FR-43/44) and manage units and visits (S-37)."""

from __future__ import annotations

import secrets
from datetime import date, time
from typing import Any

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.services import BaseService
from apps.core.validators import is_egyptian_mobile, normalize_egyptian_mobile

from .models import MobileUnit, UnitVisit, VanReport


class AuditAction:
    """Audit action names written by this app."""

    VAN_REPORTED = "van_report.created"
    VAN_REPORT_REVIEWED = "van_report.reviewed"
    UNIT_SAVED = "mobile_unit.saved"
    VISIT_SAVED = "unit_visit.saved"
    VISIT_DELETED = "unit_visit.deleted"


class VanReportService(BaseService):
    """Create and review reports about vans that are not in the official registry."""

    REFERENCE_ATTEMPTS = 5

    @staticmethod
    def _new_reference() -> str:
        # Random, not sequential: the reference reveals nothing about report volume.
        return f"VR-{secrets.randbelow(900_000) + 100_000}"

    def create(self, *, code: str, location: str, details: str, phone: str = "") -> VanReport:
        """Store a public report and audit it.

        Raises:
            ValidationFailed: phone given but not an Egyptian mobile number.
        """
        if phone and not is_egyptian_mobile(phone):
            raise ValidationFailed(details={"fields": {"phone": ["Enter an Egyptian mobile number."]}})
        for _ in range(self.REFERENCE_ATTEMPTS):
            try:
                with transaction.atomic():
                    report = VanReport.objects.create(
                        reference=self._new_reference(),
                        reported_code=code.strip().upper()[:40],
                        location=location.strip(),
                        details=details.strip(),
                        phone=normalize_egyptian_mobile(phone) if phone else "",
                    )
                break
            except IntegrityError:  # reference collision: try another
                continue
        else:  # pragma: no cover - 5 collisions in 900k is practically impossible
            raise RuntimeError("Could not allocate a report reference.")
        self.audit(AuditAction.VAN_REPORTED, target=report, reference=report.reference)
        return report

    @transaction.atomic
    def review(self, report: VanReport, *, status: str, note: str = "") -> VanReport:
        """Mark a report reviewed or dismissed (staff only, enforced by the view's permission)."""
        if status not in {VanReport.Status.REVIEWED, VanReport.Status.DISMISSED}:
            raise ValidationFailed(details={"fields": {"status": ["Choose reviewed or dismissed."]}})
        report.status = status
        report.staff_note = note
        report.reviewed_by = self.actor
        report.reviewed_at = timezone.now()
        report.save(update_fields=["status", "staff_note", "reviewed_by", "reviewed_at", "updated_at"])
        self.audit(AuditAction.VAN_REPORT_REVIEWED, target=report, status=status)
        return report


class MobileUnitService(BaseService):
    """Staff manage the van registry and its schedule. Every change is audited."""

    UNIT_FIELDS = ("plate", "team_leader_en", "team_leader_ar", "registration_valid_until", "is_active")

    @transaction.atomic
    def save_unit(self, unit: MobileUnit | None, data: dict[str, Any]) -> MobileUnit:
        """Create (unit=None, `code` required) or update a unit."""
        if unit is None:
            if MobileUnit.objects.filter(code=data["code"]).exists():
                raise Conflict("A unit with this code already exists.", code="unit_code_taken")
            unit = MobileUnit(code=data["code"])
        for field in self.UNIT_FIELDS:
            if field in data:
                setattr(unit, field, data[field])
        unit.full_clean()
        unit.save()
        self.audit(AuditAction.UNIT_SAVED, target=unit, fields=sorted(k for k in data if k in self.UNIT_FIELDS))
        return unit

    @transaction.atomic
    def save_visit(self, visit: UnitVisit | None, data: dict[str, Any], *, today: date) -> UnitVisit:
        """Create or update a visit. Past visits are history and cannot change.

        Raises:
            ValidationFailed: past date, closing before opening, unit not registered that day.
            Conflict: the van already has a visit that day.
        """
        if visit is not None and visit.date < today:
            raise Conflict("Past visits cannot be changed.", code="visit_in_past")
        visit = visit or UnitVisit()
        for field, value in data.items():
            setattr(visit, field, value)
        if visit.date < today:
            raise ValidationFailed(details={"fields": {"date": ["Choose today or a later date."]}})
        opens: time = visit.opens
        if opens >= visit.closes:
            raise ValidationFailed(details={"fields": {"closes": ["Closing time must be after opening time."]}})
        if not visit.unit.is_registered_on(visit.date):
            raise ValidationFailed(details={"fields": {"unit": ["This unit is not registered on that date."]}})
        clash = UnitVisit.objects.filter(unit=visit.unit, date=visit.date).exclude(pk=visit.pk).exists()
        if clash:
            raise Conflict("This van already has a visit that day.", code="visit_clash")
        visit.save()
        self.audit(AuditAction.VISIT_SAVED, target=visit, unit=visit.unit.code, date=str(visit.date))
        return visit

    @transaction.atomic
    def delete_visit(self, visit: UnitVisit, *, today: date) -> None:
        """Cancel an upcoming visit."""
        if visit.date < today:
            raise Conflict("Past visits are kept as history.", code="visit_in_past")
        self.audit(
            AuditAction.VISIT_DELETED, target=f"places.UnitVisit:{visit.pk}", unit=visit.unit.code, date=str(visit.date)
        )
        visit.delete()
