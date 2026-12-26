"""Hospital portal: what a hospital requester may see and do (S-20…S-23; FR-26, FR-45, FR-46).

Every query here is scoped to the user's own hospital. Another hospital's
request answers "not found" (never "forbidden"), so codes cannot be probed.
No phone number is ever stored with a hospital request: only the file number.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q, QuerySet
from django.utils import timezone

from apps.accounts.models import User
from apps.core.exceptions import Conflict, NotFound, ValidationFailed
from apps.core.models import AuditLog
from apps.core.services import AuditService, BaseService
from apps.notifications.models import OutreachCampaign

from .models import Hospital, HospitalRequest, UrgentRequest
from .processing import AuditAction as ProcessingAction
from .processing import RequestProcessingService
from .selectors import hospital_request_by_code, hospital_request_list, urgent_request_by_code
from .services import UrgentRequestService

#: How long each urgency level gives the blood bank (same promise as the public form, S-08).
URGENCY_WINDOW: dict[str, timedelta] = {
    UrgentRequest.Urgency.CRITICAL: timedelta(hours=6),
    UrgentRequest.Urgency.URGENT: timedelta(hours=24),
    UrgentRequest.Urgency.PLANNED: timedelta(days=3),
}

#: A file number looks like "KA-2291" or "2026/118": letters, digits, - / . and spaces.
FILE_NUMBER = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\-/. ]{1,38}$")
#: Anything that looks like a phone number (8+ digits once separators are removed).
PHONE_LIKE = re.compile(r"\d{8,}")


class AuditAction:
    URGENT_CONFIRMED = "urgent_request.hospital_confirmed"
    URGENT_REJECTED = "urgent_request.hospital_rejected"


def hospital_of(user: User) -> Hospital:
    """The hospital a requester works for (IsHospitalRequester guarantees the link exists)."""
    return user.hospital_profile.hospital  # type: ignore[attr-defined]


def validate_file_number(value: str) -> str:
    """S-21: a hospital file number, never a phone number or a name with spaces only.

    Raises:
        ValidationFailed: empty, odd characters, or looks like a phone number.
    """
    cleaned = " ".join(value.split())
    if not FILE_NUMBER.match(cleaned):
        raise ValidationFailed(details={"fields": {"patient_ref": ["Use the hospital file number, e.g. KA-2291."]}})
    if PHONE_LIKE.search(re.sub(r"[\s\-/.]", "", cleaned)):
        raise ValidationFailed(details={"fields": {"patient_ref": ["Do not enter a phone number here."]}})
    return cleaned


# --- Reads -------------------------------------------------------------------------------------


def own_requests(user: User, *, status: str | None = None, search: str | None = None) -> QuerySet[HospitalRequest]:
    """S-20: this hospital's requests, soonest deadline first."""
    return hospital_request_list(status=status, hospital_id=hospital_of(user).pk, search=search).annotate(
        reserved_total=Count("reserved_units")
    )


def own_request(user: User, code: str) -> HospitalRequest:
    """S-22: one of this hospital's requests. Raises NotFound for any other hospital's code."""
    return hospital_request_by_code(code=code, hospital_id=hospital_of(user).pk)


def request_timeline(request: HospitalRequest) -> list[dict[str, object]]:
    """S-22 status timeline, read from the append-only audit log (FR-05).

    Returns `[{"event": "created" | "reserved" | "released" | "issued" | "rejected" | "cancelled" |
    "edited", "at": ...}]`.
    Who acted is not exposed to the hospital: only what happened and when.
    """
    target = AuditService.describe_target(request)
    prefix = "hospital_request."
    rows = (
        AuditLog.objects.filter(target=target, action__startswith=prefix)
        .order_by("created_at", "pk")
        .values_list("action", "created_at")
    )
    timeline = [{"event": action.removeprefix(prefix), "at": at} for action, at in rows]
    if not timeline or timeline[0]["event"] != "created":
        timeline.insert(0, {"event": "created", "at": request.created_at})
    return timeline


def urgent_for_hospital(user: User, *, pending_only: bool = False) -> QuerySet[UrgentRequest]:
    """S-23: public urgent requests that name this hospital, newest first."""
    qs = UrgentRequest.objects.filter(hospital=hospital_of(user)).order_by("-created_at")
    if pending_only:
        qs = qs.filter(hospital_confirmed_at__isnull=True, rejected=False).exclude(stage=UrgentRequest.Stage.DELIVERED)
    return qs


def own_urgent(user: User, code: str) -> UrgentRequest:
    """One urgent request naming this hospital. Raises NotFound otherwise."""
    request = urgent_request_by_code(code=code)
    if request.hospital_id != hospital_of(user).pk:
        raise NotFound("No request matches this code.")
    return request


def hospital_summary(user: User) -> dict[str, object]:
    """KPI cards on top of S-20."""
    hospital = hospital_of(user)
    month_start = timezone.localdate().replace(day=1)
    counts = HospitalRequest.objects.filter(hospital=hospital).aggregate(
        open=Count("pk", filter=Q(status__in=HospitalRequest.OPEN)),
        pending=Count("pk", filter=Q(status=HospitalRequest.Status.PENDING)),
        issued_this_month=Count("pk", filter=Q(status=HospitalRequest.Status.ISSUED, issued_at__date__gte=month_start)),
    )
    return {
        "hospital": {"en": hospital.name_en, "ar": hospital.name_ar},
        **counts,
        "urgent_to_confirm": urgent_for_hospital(user, pending_only=True).count(),
    }


# --- Writes ------------------------------------------------------------------------------------


@dataclass(frozen=True)
class NewHospitalRequest:
    """Validated S-21 input."""

    blood_group: str
    component: str
    units: int
    urgency: str
    patient_ref: str


def edit_request(actor: User, request: HospitalRequest, data: NewHospitalRequest) -> HospitalRequest:
    """S-22 / S-35: correct a waiting request. A new urgency restarts the deadline (6 h / 24 h / 3 days)."""
    return RequestProcessingService(actor=actor).edit(
        request,
        blood_group=data.blood_group,
        component=data.component,
        units=data.units,
        urgency=data.urgency,
        patient_ref=validate_file_number(data.patient_ref),
        needed_by=timezone.now() + URGENCY_WINDOW[data.urgency],
    )


class HospitalPortalService(BaseService):
    """Actions a hospital requester takes on their own hospital's requests."""

    def create_request(self, data: NewHospitalRequest) -> HospitalRequest:
        """S-21: a new request; the deadline follows the urgency (6 h / 24 h / 3 days)."""
        assert self.actor is not None
        return RequestProcessingService(actor=self.actor).create(
            hospital=hospital_of(self.actor),
            blood_group=data.blood_group,
            component=data.component,
            units=data.units,
            urgency=data.urgency,
            needed_by=timezone.now() + URGENCY_WINDOW[data.urgency],
            patient_ref=validate_file_number(data.patient_ref),
        )

    def cancel(self, request: HospitalRequest) -> HospitalRequest:
        """S-22: withdraw a request that is still waiting."""
        return RequestProcessingService(actor=self.actor).cancel(request)

    @transaction.atomic
    def confirm_urgent(self, urgent: UrgentRequest) -> UrgentRequest:
        """S-23 / FR-46: the hospital confirms it really sent this public request.

        A confirmed request is verified (staff then process it); only verified
        requests may ever alert donors, and a human still approves each alert.

        Raises:
            Conflict: rejected, delivered or already confirmed.
        """
        urgent = UrgentRequest.objects.select_for_update().get(pk=urgent.pk)
        if urgent.rejected or urgent.stage == UrgentRequest.Stage.DELIVERED:
            raise Conflict("This request is closed.", code="request_closed")
        if urgent.hospital_confirmed_at is not None:
            raise Conflict("This request is already confirmed.", code="urgent_already_confirmed")
        urgent.hospital_confirmed_at = timezone.now()
        urgent.hospital_confirmed_by = self.actor
        urgent.save(update_fields=["hospital_confirmed_at", "hospital_confirmed_by", "updated_at"])
        self.audit(AuditAction.URGENT_CONFIRMED, target=urgent, code=urgent.code)
        if urgent.stage == UrgentRequest.Stage.RECEIVED:
            UrgentRequestService(actor=self.actor).verify(urgent)
        urgent.refresh_from_db()
        return urgent

    @transaction.atomic
    def reject_urgent(self, urgent: UrgentRequest, *, reason: str) -> UrgentRequest:
        """S-23: the hospital did not send this request (or no longer needs it). A reason is required.

        Any linked processing request is rejected too (reserved units go back on the
        shelf) and donor alerts still waiting for approval are withdrawn.
        """
        reason = reason.strip()
        if not reason:
            raise ValidationFailed(details={"fields": {"reason": ["A reason is required."]}})
        urgent = UrgentRequest.objects.select_for_update().get(pk=urgent.pk)
        linked = getattr(urgent, "hospital_request", None)
        if linked is not None and linked.status in HospitalRequest.OPEN:
            RequestProcessingService(actor=self.actor).reject(linked, reason=reason)
        else:
            UrgentRequestService(actor=self.actor).reject(urgent, note=reason)
        withdrawn = OutreachCampaign.objects.filter(urgent_request=urgent, status=OutreachCampaign.Status.DRAFT).update(
            status=OutreachCampaign.Status.REJECTED,
            reject_reason="The hospital rejected the request.",
            decided_at=timezone.now(),
        )
        self.audit(AuditAction.URGENT_REJECTED, target=urgent, code=urgent.code, alerts_withdrawn=withdrawn)
        urgent.refresh_from_db()
        return urgent


#: Timeline events the frontend knows how to label (must match processing.AuditAction).
TIMELINE_EVENTS = tuple(
    action.removeprefix("hospital_request.")
    for action in (
        ProcessingAction.CREATED,
        ProcessingAction.RESERVED,
        ProcessingAction.RELEASED,
        ProcessingAction.ISSUED,
        ProcessingAction.REJECTED,
        ProcessingAction.CANCELLED,
        ProcessingAction.EDITED,
    )
)
