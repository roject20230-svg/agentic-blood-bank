"""Small geography helpers for urgent alerts (FR-47) and "nearest place" (S-06).

No map service is called: distances are straight-line (haversine) between stored
coordinates, which is enough to pick donors "within 25 km" of a hospital.
A donor who never shared a location is placed at the centre of their governorate,
computed from the real blood centres we already store (places app).
"""

from __future__ import annotations

from decimal import Decimal
from math import asin, cos, radians, sin, sqrt

EARTH_RADIUS_KM = 6371.0

Point = tuple[float, float]


def distance_km(a: Point, b: Point) -> float:
    """Great-circle distance between two (latitude, longitude) points, in km."""
    lat1, lon1, lat2, lon2 = map(radians, (a[0], a[1], b[0], b[1]))
    h = sin((lat2 - lat1) / 2) ** 2 + cos(lat1) * cos(lat2) * sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_KM * asin(sqrt(h))


def as_point(lat: Decimal | float | None, lng: Decimal | float | None) -> Point | None:
    if lat is None or lng is None:
        return None
    return (float(lat), float(lng))


def governorate_centres() -> dict[str, Point]:
    """{governorate: average (lat, lng) of its blood centres}. One small query."""
    from django.db.models import Avg

    from apps.places.models import Centre

    rows = Centre.objects.values("governorate").annotate(lat=Avg("latitude"), lng=Avg("longitude"))
    return {r["governorate"]: (float(r["lat"]), float(r["lng"])) for r in rows if r["lat"] is not None}


def round_location(lat: float, lng: float) -> tuple[Decimal, Decimal]:
    """Keep ~1 km precision only: enough for alerts, not enough to find someone's door."""
    return (Decimal(f"{lat:.2f}"), Decimal(f"{lng:.2f}"))
