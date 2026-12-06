"""Read queries for hospitals and urgent requests."""
from __future__ import annotations

from django.db.models import Q, QuerySet

from apps.core.exceptions import NotFound

from .models import Hospital, HospitalRequest, UrgentRequest


def hospital_list() -> QuerySet[Hospital]:
    """Active hospitals, for the S-08 dropdown."""
    return Hospital.objects.filter(is_active=True).order_by("name_en")


def urgent_request_by_code(*, code: str) -> UrgentRequest:
    """One request with its hospital and timeline loaded (2 queries).

    Raises:
        NotFound: unknown code.
    """
    request = (
        UrgentRequest.objects.select_related("hospital")
        .prefetch_related("events")
        .filter(code="".join(code.split()).upper())
        .first()
    )
    if request is None:
        raise NotFound("No request matches this code.")
    return request


def urgent_request_list(*, stage: str | None = None, open_only: bool = False) -> QuerySet[UrgentRequest]:
    """Urgent requests for staff review, most urgent deadline first."""
    qs = UrgentRequest.objects.select_related("hospital").order_by("rejected", "needed_by")
    if stage:
        qs = qs.filter(stage=stage)
    if open_only:
        qs = qs.filter(rejected=False).exclude(stage=UrgentRequest.Stage.DELIVERED)
    return qs


def hospital_request_list(
    *, status: str | None = None, hospital_id: int | None = None, search: str | None = None
) -> QuerySet[HospitalRequest]:
    """Requests queue (staff: all hospitals; requesters: pass their hospital)."""
    qs = HospitalRequest.objects.select_related("hospital", "requested_by", "source_urgent")
    if status == "open":
        qs = qs.filter(status__in=HospitalRequest.OPEN)
    elif status and status != "all":
        qs = qs.filter(status=status)
    if hospital_id is not None:
        qs = qs.filter(hospital_id=hospital_id)
    if search:
        term = search.strip()
        qs = qs.filter(Q(code__icontains=term) | Q(patient_ref__icontains=term) | Q(hospital__name_en__icontains=term))
    return qs


def hospital_request_by_code(*, code: str, hospital_id: int | None = None) -> HospitalRequest:
    """One request (optionally only within a hospital, for requesters).

    Raises:
        NotFound: unknown code (or another hospital's request: same answer on purpose).
    """
    qs = hospital_request_list(hospital_id=hospital_id).prefetch_related("reserved_units")
    request = qs.filter(code="".join(code.split()).upper()).first()
    if request is None:
        raise NotFound("No request matches this code.")
    return request
