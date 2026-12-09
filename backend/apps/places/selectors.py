"""Read queries for places (S-06) and van verification (S-07)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import Decimal
from urllib.parse import quote

from django.db.models import Count, Q, QuerySet

from .models import Centre, CentreStock, MobileUnit, UnitVisit, VanReport

#: How far ahead the public schedule shows mobile-unit visits.
SCHEDULE_DAYS = 30


@dataclass(frozen=True)
class PlaceRow:
    """One row of GET /api/places/ (the frontend's `Place` type)."""

    id: str
    kind: str
    code: str | None
    name: dict[str, str]
    address: dict[str, str]
    governorate: str
    lat: Decimal
    lng: Decimal
    #: "HH:MM", or "" when the centre does not publish its hours ("Call to confirm the hours").
    opens: str
    closes: str
    date: date | None
    #: main_centre | regional_centre | red_crescent | mobile_van
    type: str = "main_centre"
    phone: str = ""
    source_url: str = ""
    #: Synthetic demo data: shown with the "Demo data for testing only" badge.
    is_demo: bool = False
    #: exact | geocoded | approximate_city (how exact the map pin is)
    coords_precision: str = "exact"
    #: Free "Open in Google Maps" link (no API key).
    maps_url: str = ""
    #: Blood groups low or critical at this centre (demo stock levels only).
    needs: list[str] = field(default_factory=list)


def _hhmm(value: object) -> str:
    return value.strftime("%H:%M") if value else ""  # type: ignore[attr-defined]


def maps_url(lat: Decimal, lng: Decimal, *, precise: bool = True, text: str = "") -> str:
    """Google Maps link (free, no key). A city-level pin would mislead, so approximate places
    are searched by name and address instead of coordinates."""
    query = f"{lat},{lng}" if precise or not text else text
    return f"https://www.google.com/maps/search/?api=1&query={quote(query)}"


def visits_scheduled(*, today: date) -> QuerySet[UnitVisit]:
    """Visits from today for SCHEDULE_DAYS, by registered units only (unofficial vans are never listed)."""
    return (
        UnitVisit.objects.select_related("unit")
        .filter(
            date__gte=today,
            date__lte=today + timedelta(days=SCHEDULE_DAYS),
            unit__is_active=True,
            unit__registration_valid_until__gte=today,
        )
        .order_by("date", "opens")
    )


def _centre_row(centre: Centre, needs: list[str]) -> PlaceRow:
    precise = centre.coords_precision != "approximate_city"
    return PlaceRow(
        id=f"centre-{centre.pk}",
        kind="centre",
        code=None,
        name={"en": centre.name_en, "ar": centre.name_ar},
        address={"en": centre.address_en or centre.address_ar, "ar": centre.address_ar or centre.address_en},
        governorate=centre.governorate,
        lat=centre.latitude,
        lng=centre.longitude,
        opens=_hhmm(centre.opens),
        closes=_hhmm(centre.closes),
        date=None,
        type=centre.type,
        phone=centre.phone,
        source_url=centre.source_url,
        is_demo=centre.is_demo,
        coords_precision=centre.coords_precision,
        maps_url=maps_url(
            centre.latitude, centre.longitude, precise=precise, text=f"{centre.name_ar} {centre.address_ar}"
        ),
        needs=needs,
    )


def _visit_row(visit: UnitVisit) -> PlaceRow:
    return PlaceRow(
        id=f"visit-{visit.pk}",
        kind="mobile",
        code=visit.unit.code,
        name={"en": visit.name_en, "ar": visit.name_ar},
        address={"en": visit.address_en, "ar": visit.address_ar},
        governorate=visit.governorate,
        lat=visit.latitude,
        lng=visit.longitude,
        opens=_hhmm(visit.opens),
        closes=_hhmm(visit.closes),
        date=visit.date,
        type="mobile_van",
        is_demo=visit.unit.is_demo,
        coords_precision="exact",
        maps_url=maps_url(visit.latitude, visit.longitude),
    )


def place_list(*, today: date) -> list[PlaceRow]:
    """The active centres (main centre first) followed by upcoming mobile-unit visits (three queries)."""
    needs: dict[int, list[str]] = {}
    for centre_id, group in CentreStock.objects.filter(level__in=["low", "critical"]).values_list(
        "centre_id", "blood_group"
    ):
        needs.setdefault(centre_id, []).append(group)
    centres = Centre.objects.filter(is_active=True).order_by("type", "governorate", "pk")
    rows = [_centre_row(c, sorted(needs.get(c.pk, []))) for c in centres]
    return rows + [_visit_row(v) for v in visits_scheduled(today=today)]


def registered_unit(*, code: str, today: date) -> MobileUnit | None:
    """The unit with this code if it is officially registered today, else None (FR-41)."""
    unit = MobileUnit.objects.filter(code=code).first()
    return unit if unit and unit.is_registered_on(today) else None


def next_visit(*, unit: MobileUnit, today: date) -> PlaceRow | None:
    """Today's or the next scheduled visit of `unit`, in the same shape as the places list."""
    visit = visits_scheduled(today=today).filter(unit=unit).first()
    return _visit_row(visit) if visit else None


def van_report_list(*, status: str | None = None) -> QuerySet[VanReport]:
    """Reports for staff review, newest first (FR-44)."""
    qs = VanReport.objects.select_related("reviewed_by")
    return qs.filter(status=status) if status and status != "all" else qs


def mobile_unit_list(*, today: date) -> QuerySet[MobileUnit]:
    """All units with the number of upcoming visits."""
    return MobileUnit.objects.annotate(upcoming_visits=Count("visits", filter=Q(visits__date__gte=today))).order_by(
        "code"
    )


def visit_list(
    *, date_from: date | None = None, date_to: date | None = None, unit_code: str | None = None
) -> QuerySet[UnitVisit]:
    """Visits for the schedule table."""
    qs = UnitVisit.objects.select_related("unit")
    if date_from:
        qs = qs.filter(date__gte=date_from)
    if date_to:
        qs = qs.filter(date__lte=date_to)
    if unit_code:
        qs = qs.filter(unit__code=unit_code)
    return qs.order_by("date", "opens")
