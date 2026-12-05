"""Urgent request use-cases (FR-45 submit, FR-46 staff verification, FR-48 progress)."""
from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import datetime

from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.services import BaseService
from apps.core.validators import is_egyptian_mobile, normalize_egyptian_mobile

from .models import Hospital, UrgentRequest, UrgentRequestEvent

Stage = UrgentRequest.Stage
STAGE_ORDER: tuple[str, ...] = tuple(Stage.values)


class AuditAction:
    CREATED = "urgent_request.created"
    ADVANCED = "urgent_request.advanced"
    REJECTED = "urgent_request.rejected"


@dataclass(frozen=True)
class NewUrgentRequest:
    """Validated S-08 input."""

    hospital: Hospital
    ward: str
    blood_group: str
    component: str
    units: int
    urgency: str
    needed_by: datetime
    patient_ref: str
    notes: str
    contact_name: str
    contact_phone: str
    doctor_confirmed: bool


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class UrgentRequestService(BaseService):
    """Creates requests (public) and moves them through the workflow (staff)."""

    CODE_ATTEMPTS = 5

    def create(self, data: NewUrgentRequest) -> UrgentRequest:
        """Store a new request at stage "received". No donor is alerted until staff verify it (FR-46).

        Raises:
            ValidationFailed: needed_by in the past, bad phone, doctor not confirmed.
        """
        if data.needed_by <= timezone.now():
            raise _field_error("needed_by", "Choose a time in the future.")
        if not is_egyptian_mobile(data.contact_phone):
            raise _field_error("contact_phone", "Enter an Egyptian mobile number.")
        if not data.doctor_confirmed:
            raise _field_error("doctor_confirmed", "A treating doctor must approve the request.")

        for _ in range(self.CODE_ATTEMPTS):
            try:
                with transaction.atomic():
                    request = UrgentRequest.objects.create(
                        code=self._new_code(),
                        hospital=data.hospital,
                        ward=data.ward.strip(),
                        blood_group=data.blood_group,
                        component=data.component,
                        units=data.units,
                        urgency=data.urgency,
                        needed_by=data.needed_by,
                        patient_ref=data.patient_ref.strip(),
                        notes=data.notes.strip(),
                        contact_name=data.contact_name.strip(),
                        contact_phone=normalize_egyptian_mobile(data.contact_phone),
                        doctor_confirmed=True,
                    )
                    UrgentRequestEvent.objects.create(request=request, stage=Stage.RECEIVED)
                break
            except IntegrityError:  # code collision: draw another
                continue
        else:  # pragma: no cover
            raise RuntimeError("Could not allocate a request code.")
        self.audit(AuditAction.CREATED, target=request, code=request.code, urgency=request.urgency)
        return request

    @staticmethod
    def _new_code() -> str:
        # Random, so codes cannot be guessed by counting up from your own.
        return f"UR-{timezone.localdate().year}-{secrets.randbelow(90_000) + 10_000:05d}"

    @transaction.atomic
    def advance(self, request: UrgentRequest, *, units_ready: int | None = None) -> UrgentRequest:
        """Move to the next stage (staff). Reaching "ready" means every unit is ready.

        Raises:
            Conflict: the request is rejected or already delivered.
            ValidationFailed: units_ready out of range.
        """
        request = UrgentRequest.objects.select_for_update().get(pk=request.pk)
        if request.rejected or request.stage == Stage.DELIVERED:
            raise Conflict("This request is closed.", code="request_closed")
        if units_ready is not None:
            if not 0 <= units_ready <= request.units:
                raise _field_error("units_ready", f"Between 0 and {request.units}.")
            request.units_ready = units_ready
        next_stage = STAGE_ORDER[STAGE_ORDER.index(request.stage) + 1]
        if next_stage in (Stage.READY, Stage.DELIVERED):
            request.units_ready = request.units
        request.stage = next_stage
        request.save(update_fields=["stage", "units_ready", "updated_at"])
        UrgentRequestEvent.objects.create(request=request, stage=next_stage, actor=self.actor)
        self.audit(AuditAction.ADVANCED, target=request, stage=next_stage)
        return request

    @transaction.atomic
    def reject(self, request: UrgentRequest, *, note: str) -> UrgentRequest:
        """Stop a request the hospital could not confirm (only before units are ready)."""
        request = UrgentRequest.objects.select_for_update().get(pk=request.pk)
        if request.rejected or STAGE_ORDER.index(request.stage) >= STAGE_ORDER.index(Stage.READY):
            raise Conflict("This request can no longer be rejected.", code="request_closed")
        request.rejected = True
        request.save(update_fields=["rejected", "updated_at"])
        UrgentRequestEvent.objects.create(
            request=request, stage=UrgentRequestEvent.REJECTED, actor=self.actor, note=note
        )
        self.audit(AuditAction.REJECTED, target=request)
        return request
