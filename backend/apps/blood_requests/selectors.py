"""Read queries for hospitals and urgent requests."""
from __future__ import annotations

from django.db.models import QuerySet

from apps.core.exceptions import NotFound

from .models import Hospital, UrgentRequest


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
