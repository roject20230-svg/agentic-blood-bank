"""Read queries about donors (S-31) and donations (S-11)."""

from __future__ import annotations

from datetime import timedelta

from django.db.models import Count, Max, Q, QuerySet
from django.utils import timezone

from apps.core.exceptions import NotFound

from .models import Donation, Donor
from .services import DAYS_BETWEEN_DONATIONS


def donor_list(
    *,
    search: str | None = None,
    blood_group: str | None = None,
    governorate: str | None = None,
    eligible_only: bool = False,
) -> QuerySet[Donor]:
    """Donors with `last_donation` and `donations_count` annotated.

    `search` matches name, donor code, phone or the last 4 digits of the national ID.
    """
    qs = Donor.objects.select_related("user").annotate(
        last_donation=Max("donations__donated_on"), donations_count=Count("donations")
    )
    if search:
        term = search.strip()
        qs = qs.filter(
            Q(donor_code__icontains=term)
            | Q(user__first_name__icontains=term)
            | Q(user__last_name__icontains=term)
            | Q(user__phone__icontains=term)
            | Q(national_id_last4=term)
        )
    if blood_group:
        qs = qs.filter(blood_group=blood_group)
    if governorate:
        qs = qs.filter(governorate=governorate)
    if eligible_only:
        cutoff = timezone.localdate() - timedelta(days=DAYS_BETWEEN_DONATIONS)
        qs = qs.filter(Q(last_donation__isnull=True) | Q(last_donation__lte=cutoff))
    return qs.order_by("-created_at")


def donor_by_code(*, donor_code: str) -> Donor:
    """One donor (annotated like the list). Raises NotFound."""
    donor = donor_list().filter(donor_code=donor_code.strip().upper()).first()
    if donor is None:
        raise NotFound("Donor not found.")
    return donor


def donations_of(donor: Donor) -> QuerySet[Donation]:
    """A donor's donations, newest first, with their unit."""
    return donor.donations.select_related("unit").order_by("-donated_on")
