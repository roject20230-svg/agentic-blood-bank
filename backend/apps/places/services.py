"""Business actions for places: report an unregistered van (FR-43) and review reports (FR-44)."""
from __future__ import annotations

import secrets

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import ValidationFailed
from apps.core.services import BaseService
from apps.core.validators import is_egyptian_mobile, normalize_egyptian_mobile

from .models import VanReport


class AuditAction:
    """Audit action names written by this app."""

    VAN_REPORTED = "van_report.created"
    VAN_REPORT_REVIEWED = "van_report.reviewed"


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
