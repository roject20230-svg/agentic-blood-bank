"""Inventory Watch agent — stock tracking, shortage alert and blood expiry (agents 1, 3, 4, 5 of the list).

Rules in the system say a group is "critical/low/ok" by FIXED thresholds. This agent adds
the forecast: 60 units of O+ looks fine, but if hospitals use 15 a day it lasts only 4 days;
and 20 units of AB- look "low", but at 0.4 a day they last 50 days. So it measures stock in
DAYS OF COVER, not units, and predicts the day the shortage starts. The fixed thresholds stay
as safety floors.

Pure functions, standard library only: easy to test and to explain in the discussion.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

#: Days of cover below which a group is at risk (tunable, documented in Chapter 3).
CRITICAL_DAYS = 3
HIGH_DAYS = 5
MEDIUM_DAYS = 7
#: Expiring units beyond expected use that are worth telling staff about.
WASTE_MIN_UNITS = 3
#: Minimum free units of each COMPONENT per group. A group can have whole blood but no
#: platelets (they last 5 days) or no red cells: that is a shortage too.
COMPONENT_FLOORS = {"rbc": 3, "platelets": 2, "plasma": 2}


def daily_need(group: dict[str, Any]) -> float:
    """Units per day the group will likely use: the 7-day forecast, else last month's average."""
    if group.get("forecast_7_days") is not None:
        return float(group["forecast_7_days"]) / 7
    return float(group.get("used_last_30_days") or 0) / 30


def assess(group: dict[str, Any], today: date) -> dict[str, Any]:
    """One group's risk: days of cover, level, expected shortage date and expiring surplus."""
    need = daily_need(group)
    # Units already promised to open hospital requests are not really free.
    free = max(int(group["available"]) - int(group.get("units_requested_open") or 0), 0)
    cover = round(free / need, 1) if need > 0 else None

    if cover is None:  # no usage history: fall back to the fixed thresholds
        level = {"critical": "critical", "low": "high"}.get(str(group.get("status")), "ok")
    elif cover < CRITICAL_DAYS:
        level = "critical"
    elif cover < HIGH_DAYS:
        level = "high"
    elif cover < MEDIUM_DAYS:
        level = "medium"
    else:
        level = "ok"
    # Safety floors from the fixed thresholds: rare groups are slow to collect, so a group below
    # its critical threshold is never "ok", even when it is rarely used.
    below_minimum = group.get("status") == "critical" and level in ("ok", "medium")
    if below_minimum:
        level = "high"
    elif group.get("status") == "low" and level == "ok":
        level = "medium"
    if group.get("urgent_requests_open") and level in ("ok", "medium"):
        level = "high"  # a confirmed emergency for this group is waiting
    # Component check: none left of a component is "high"; under its floor is at least "medium".
    components = group.get("components") or {}
    short_components = [c for c, floor in COMPONENT_FLOORS.items() if c in components and components[c] < floor]
    if any(components.get(c) == 0 for c in short_components) and level in ("ok", "medium"):
        level = "high"
    elif short_components and level == "ok":
        level = "medium"

    shortage_on = (today + timedelta(days=int(cover))).isoformat() if cover is not None and cover < 30 else None
    expected_use_7 = need * 7
    surplus = int(group.get("expiring_7_days") or 0) - round(expected_use_7)
    return {
        "blood_group": group["blood_group"],
        "available": int(group["available"]),
        "free": free,
        "daily_need": round(need, 2),
        "days_of_cover": cover,
        "level": level,
        "shortage_on": shortage_on,
        "expiring_7_days": int(group.get("expiring_7_days") or 0),
        "expiring_surplus": surplus if surplus >= WASTE_MIN_UNITS else 0,
        "below_minimum": below_minimum,
        "urgent_open": int(group.get("urgent_requests_open") or 0),
        "critical_below": group.get("critical_below"),
        "short_components": short_components,
        "components": {c: components[c] for c in short_components},
    }


def watch(context: dict[str, Any]) -> list[dict[str, Any]]:
    """All 8 groups, most at risk first."""
    today = date.fromisoformat(context["today"])
    order = {"critical": 0, "high": 1, "medium": 2, "ok": 3}
    rows = [assess(g, today) for g in context["groups"]]
    rows.sort(key=lambda r: (order[r["level"]], r["days_of_cover"] if r["days_of_cover"] is not None else 999))
    return rows
