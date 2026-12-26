"""Processing hospital requests: reserve, release, issue, reject (S-35; FR-26…FR-29).

Kept apart from services.py (urgent intake) because it touches inventory:
every unit change happens under a row lock in one transaction, and the public
status of a linked urgent request is updated in the same transaction.
"""

from __future__ import annotations

import secrets
from datetime import datetime

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.ai_agents.live import trigger_agents
from apps.core.compatibility import compatible_donor_groups
from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.services import BaseService
from apps.inventory.models import BloodUnit
from apps.notifications.services import NotificationService

from .models import Hospital, HospitalRequest, UrgentRequest, UrgentRequestEvent

Status = HospitalRequest.Status
Stage = UrgentRequest.Stage
#: What may be corrected while a request is waiting.
EDITABLE = ("blood_group", "component", "units", "urgency", "patient_ref")


class AuditAction:
    CREATED = "hospital_request.created"
    RESERVED = "hospital_request.reserved"
    RELEASED = "hospital_request.released"
    ISSUED = "hospital_request.issued"
    REJECTED = "hospital_request.rejected"
    CANCELLED = "hospital_request.cancelled"
    EDITED = "hospital_request.edited"


def _new_code() -> str:
    return f"HR-{timezone.localdate().year}-{secrets.randbelow(90_000) + 10_000:05d}"


def staff_link(request: HospitalRequest) -> str:
    """Opens this request on the staff queue (S-35), not just the list."""
    return f"/dashboard/staff/requests?code={request.code}"


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class RequestProcessingService(BaseService):
    """All state changes of a HospitalRequest."""

    def create(
        self,
        *,
        hospital: Hospital,
        blood_group: str,
        component: str,
        units: int,
        urgency: str,
        needed_by: datetime,
        patient_ref: str,
        notes: str = "",
        source_urgent: UrgentRequest | None = None,
    ) -> HospitalRequest:
        """New pending request; staff are notified."""
        if needed_by <= timezone.now() and source_urgent is None:
            raise _field_error("needed_by", "Choose a time in the future.")
        for _ in range(5):
            try:
                with transaction.atomic():
                    request = HospitalRequest.objects.create(
                        code=_new_code(),
                        hospital=hospital,
                        requested_by=self.actor,
                        source_urgent=source_urgent,
                        blood_group=blood_group,
                        component=component,
                        units=units,
                        urgency=urgency,
                        needed_by=needed_by,
                        patient_ref=patient_ref.strip(),
                        notes=notes.strip(),
                    )
                break
            except IntegrityError:
                continue
        else:  # pragma: no cover
            raise RuntimeError("Could not allocate a request code.")
        self.audit(AuditAction.CREATED, target=request, code=request.code)
        if source_urgent is None:
            NotificationService.notify_roles(
                [User.Role.STAFF],
                kind="hospital_request",
                title=(f"New request {request.code}", f"طلب جديد {request.code}"),
                body=(f"{hospital.name_en}: {units} × {blood_group}", f"{hospital.name_ar}: {units} × {blood_group}"),
                link=staff_link(request),
            )
        return request

    @transaction.atomic
    def reserve(self, request: HospitalRequest, *, unit_ids: list[int]) -> HospitalRequest:
        """Reserve the chosen units for this request.

        Raises:
            Conflict: request closed, or a unit is no longer available.
            ValidationFailed: incompatible/expired/wrong component, or more units than needed.
        """
        request = self._locked_open(request)
        already = request.reserved_units.count()
        if not unit_ids:
            raise _field_error("unit_ids", "Choose at least one unit.")
        if already + len(unit_ids) > request.units:
            raise _field_error("unit_ids", f"Only {request.units - already} more unit(s) needed.")
        allowed = compatible_donor_groups(request.blood_group, request.component)  # type: ignore[arg-type]
        today = timezone.localdate()
        units = list(BloodUnit.objects.select_for_update().filter(pk__in=unit_ids))
        if len(units) != len(set(unit_ids)):
            raise _field_error("unit_ids", "Unknown unit.")
        for unit in units:
            if unit.status != BloodUnit.Status.AVAILABLE:
                raise Conflict(f"{unit.unit_number} is no longer available.", code="unit_unavailable")
            if unit.blood_group not in allowed:
                raise _field_error("unit_ids", f"{unit.unit_number} ({unit.blood_group}) is not compatible.")
            if unit.component != request.component:
                raise _field_error("unit_ids", f"{unit.unit_number} is not {request.component}.")
            if unit.expires_on < today:
                raise _field_error("unit_ids", f"{unit.unit_number} has expired.")
        for unit in units:
            unit.status = BloodUnit.Status.RESERVED
            unit.reserved_for = request
            unit.save(update_fields=["status", "reserved_for", "updated_at"])
        request.status = Status.RESERVED if already + len(units) == request.units else Status.PARTIAL
        request.handled_by = self.actor
        request.save(update_fields=["status", "handled_by", "updated_at"])
        self.audit(AuditAction.RESERVED, target=request, units=[u.unit_number for u in units])
        trigger_agents("units_reserved")  # live agents: the free stock just went down
        self._sync_urgent(request)
        return request

    @transaction.atomic
    def release(self, request: HospitalRequest, *, unit_ids: list[int] | None = None) -> HospitalRequest:
        """Put reserved units back on the shelf (all, or only `unit_ids`)."""
        request = self._locked_open(request)
        units = BloodUnit.objects.select_for_update().filter(reserved_for=request, status=BloodUnit.Status.RESERVED)
        if unit_ids is not None:
            units = units.filter(pk__in=unit_ids)
        numbers = list(units.values_list("unit_number", flat=True))
        units.update(status=BloodUnit.Status.AVAILABLE, reserved_for=None, updated_at=timezone.now())
        remaining = request.reserved_units.count()
        request.status = Status.PENDING if remaining == 0 else Status.PARTIAL
        request.save(update_fields=["status", "updated_at"])
        self.audit(AuditAction.RELEASED, target=request, units=numbers)
        self._sync_urgent(request)
        return request

    @transaction.atomic
    def issue(self, request: HospitalRequest) -> HospitalRequest:
        """Hand the reserved units over to the hospital (all units must be reserved)."""
        request = self._locked_open(request)
        if request.status != Status.RESERVED:
            raise Conflict("Reserve every unit before issuing.", code="request_not_fully_reserved")
        now = timezone.now()
        request.reserved_units.update(status=BloodUnit.Status.ISSUED, issued_at=now, updated_at=now)
        request.status = Status.ISSUED
        request.issued_at = now
        request.handled_by = self.actor
        request.save(update_fields=["status", "issued_at", "handled_by", "updated_at"])
        self.audit(AuditAction.ISSUED, target=request)
        trigger_agents("units_issued")
        self._sync_urgent(request)
        if request.requested_by:
            NotificationService.notify_users(
                [request.requested_by],
                kind="request_update",
                title=(f"{request.code} issued", f"تم صرف الطلب {request.code}"),
                body=(f"{request.units} unit(s) are on their way.", f"عدد الوحدات في الطريق: {request.units}."),
                link=f"/dashboard/hospital/requests/{request.code}",
            )
        return request

    @transaction.atomic
    def reject(self, request: HospitalRequest, *, reason: str) -> HospitalRequest:
        """Refuse the request (reserved units go back on the shelf)."""
        if not reason.strip():
            raise _field_error("reason", "A reason is required.")
        request = self._locked_open(request)
        request.reserved_units.update(status=BloodUnit.Status.AVAILABLE, reserved_for=None, updated_at=timezone.now())
        request.status = Status.REJECTED
        request.reject_reason = reason.strip()[:300]
        request.handled_by = self.actor
        request.save(update_fields=["status", "reject_reason", "handled_by", "updated_at"])
        self.audit(AuditAction.REJECTED, target=request)
        urgent = request.source_urgent
        if urgent and not urgent.rejected:
            urgent.rejected = True
            urgent.save(update_fields=["rejected", "updated_at"])
            UrgentRequestEvent.objects.create(
                request=urgent, stage=UrgentRequestEvent.REJECTED, actor=self.actor, note=reason
            )
        if request.requested_by:
            NotificationService.notify_users(
                [request.requested_by],
                kind="request_update",
                title=(f"{request.code} was not approved", f"لم تتم الموافقة على الطلب {request.code}"),
                body=(reason[:300], reason[:300]),
                link=f"/dashboard/hospital/requests/{request.code}",
            )
        return request

    @transaction.atomic
    def cancel(self, request: HospitalRequest) -> HospitalRequest:
        """S-22: the hospital withdraws its own request while it is still waiting (no unit reserved yet).

        Raises:
            Conflict: the request is no longer pending.
        """
        request = HospitalRequest.objects.select_for_update().get(pk=request.pk)
        if request.status != Status.PENDING:
            raise Conflict("Only waiting requests can be cancelled.", code="request_not_pending")
        request.status = Status.CANCELLED
        request.save(update_fields=["status", "updated_at"])
        self.audit(AuditAction.CANCELLED, target=request)
        NotificationService.notify_roles(
            [User.Role.STAFF],
            kind="request_update",
            title=(f"{request.code} cancelled by the hospital", f"ألغى المستشفى الطلب {request.code}"),
            body=(request.hospital.name_en, request.hospital.name_ar),
            link=staff_link(request),
        )
        return request

    @transaction.atomic
    def edit(self, request: HospitalRequest, *, needed_by: datetime | None = None, **values: object) -> HospitalRequest:
        """Correct a request that is still waiting (S-22 by its hospital, S-35 by staff). The other side is told.

        Only while pending: once units are reserved they match the old need. A request that came
        from a public urgent request is not edited: its public status and donor alert describe it.

        Raises:
            Conflict: units are reserved, the request is closed, or it came from an urgent request.
        """
        request = HospitalRequest.objects.select_for_update().get(pk=request.pk)
        if not request.can_edit:
            raise Conflict("Only waiting requests can be edited.", code="request_not_editable")
        before = f"{request.units} × {request.blood_group}"
        changed = [name for name in EDITABLE if name in values and getattr(request, name) != values[name]]
        if not changed:
            return request
        for name in changed:
            setattr(request, name, values[name])
        fields = [*changed, "updated_at"]
        if needed_by is not None and "urgency" in changed:
            request.needed_by = needed_by
            fields.append("needed_by")
        request.save(update_fields=fields)
        after = f"{request.units} × {request.blood_group}"
        self.audit(AuditAction.EDITED, target=request, changed=changed, before=before, after=after)
        body = before if before == after else f"{before} → {after}"
        title = (f"Request {request.code} was edited", f"عُدِّل الطلب {request.code}")
        if self.actor is not None and self.actor.role == User.Role.REQUESTER:
            NotificationService.notify_roles(
                [User.Role.STAFF],
                kind="request_update",
                title=title,
                body=(f"{request.hospital.name_en}: {body}", f"{request.hospital.name_ar}: {body}"),
                link=staff_link(request),
            )
        elif request.requested_by:
            NotificationService.notify_users(
                [request.requested_by],
                kind="request_update",
                title=title,
                body=(f"By the blood bank: {body}", f"من بنك الدم: {body}"),
                link=f"/dashboard/hospital/requests/{request.code}",
            )
        return request

    @staticmethod
    def _locked_open(request: HospitalRequest) -> HospitalRequest:
        locked = HospitalRequest.objects.select_for_update().get(pk=request.pk)
        if locked.status not in HospitalRequest.OPEN:
            raise Conflict("This request is closed.", code="request_closed")
        return locked

    def _sync_urgent(self, request: HospitalRequest) -> None:
        """Mirror progress on the public status page of a linked urgent request (FR-48)."""
        urgent = request.source_urgent
        if urgent is None or urgent.rejected:
            return
        reserved = request.reserved_units.count()
        target = {
            Status.PENDING: Stage.VERIFIED,
            Status.PARTIAL: Stage.MATCHING,
            Status.RESERVED: Stage.READY,
            Status.ISSUED: Stage.DELIVERED,
        }.get(request.status)  # type: ignore[call-overload]
        urgent.units_ready = min(reserved, urgent.units) if request.status != Status.ISSUED else urgent.units
        if target and target != urgent.stage:
            order = list(Stage.values)
            # Walk forward through skipped stages so the public timeline stays complete.
            for stage in order[order.index(urgent.stage) + 1 : order.index(target) + 1]:
                UrgentRequestEvent.objects.create(request=urgent, stage=stage, actor=self.actor)
            if order.index(target) > order.index(urgent.stage):
                urgent.stage = target
        urgent.save(update_fields=["stage", "units_ready", "updated_at"])
