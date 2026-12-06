"""Read queries for blood units and stock."""

from __future__ import annotations

from datetime import date, timedelta

from django.db.models import Count, Q, QuerySet

from apps.core.compatibility import Component, compatible_donor_groups
from apps.core.reference import BloodGroup

from .models import BloodUnit
from .thresholds import CRITICAL_BELOW, LOW_BELOW, stock_status, thresholds

EXPIRING_SOON_DAYS = 3


def stock_summary() -> list[dict[str, object]]:
    """Per blood group: available units by component, total, and status. All 8 groups, always."""
    rows = (
        BloodUnit.objects.filter(status=BloodUnit.Status.AVAILABLE)
        .values("blood_group", "component")
        .annotate(n=Count("pk"))
    )
    by_group: dict[str, dict[str, int]] = {g: {} for g in BloodGroup.values}
    for row in rows:
        by_group[row["blood_group"]][row["component"]] = row["n"]
    levels = thresholds()
    summary = []
    for group in BloodGroup.values:
        components = by_group[group]
        total = sum(components.values())
        status = stock_status(total, levels.get(group, (CRITICAL_BELOW, LOW_BELOW)))
        summary.append({"blood_group": group, "available": total, "by_component": components, "status": status})
    return summary


def blood_needs() -> list[dict[str, str]]:
    """Groups that are critical or low, most urgent first (public hero card)."""
    needs = [row for row in stock_summary() if row["status"] != "ok"]
    needs.sort(key=lambda row: row["available"])  # type: ignore[arg-type,return-value]
    return [{"blood_group": str(row["blood_group"]), "status": str(row["status"])} for row in needs]


def unit_list(
    *,
    status: str | None = None,
    blood_group: str | None = None,
    component: str | None = None,
    expiring_within: int | None = None,
    search: str | None = None,
    today: date,
) -> QuerySet[BloodUnit]:
    """Units for the inventory table (FEFO order: first expiring first)."""
    qs = BloodUnit.objects.select_related("donation__donor", "reserved_for")
    if status:
        qs = qs.filter(status=status)
    if blood_group:
        qs = qs.filter(blood_group=blood_group)
    if component:
        qs = qs.filter(component=component)
    if expiring_within is not None:
        qs = qs.filter(status__in=BloodUnit.USABLE, expires_on__lte=today + timedelta(days=expiring_within))
    if search:
        qs = qs.filter(Q(unit_number__icontains=search.strip()))
    return qs.order_by("expires_on", "unit_number")


def expiring_units(*, today: date, days: int = EXPIRING_SOON_DAYS) -> QuerySet[BloodUnit]:
    """Usable units that expire within `days` (FR-22 alert)."""
    return unit_list(expiring_within=days, today=today).filter(expires_on__gte=today)


def suggested_units(*, blood_group: str, component: Component, count: int, today: date) -> list[BloodUnit]:
    """Available, unexpired, compatible units for a request: exact group first, then
    compatible groups, each first-expiring-first (FEFO), so nothing expires on the shelf."""
    groups = compatible_donor_groups(blood_group, component)
    units = list(
        BloodUnit.objects.filter(
            status=BloodUnit.Status.AVAILABLE, component=component, blood_group__in=groups, expires_on__gte=today
        )
    )
    units.sort(key=lambda u: (groups.index(u.blood_group), u.expires_on, u.unit_number))
    return units[: max(count * 2, count)]  # a few spare options for the operator
