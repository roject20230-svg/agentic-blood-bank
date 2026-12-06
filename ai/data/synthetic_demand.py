"""Synthetic daily blood demand (units issued per day) per blood group. No real data.

Egypt-style seasonality, so the forecasters have something real to learn:
- weekday: Friday (weekend) is quiet, Sunday–Tuesday are busiest (planned surgery);
- summer (June–August): more road accidents, more demand;
- Ramadan: fewer planned operations; the days after Eid: more accidents.
Standard library only, so the backend seed can use it too.
"""

from __future__ import annotations

import math
import random
from datetime import date, timedelta

#: Share of demand per group (roughly the Egyptian population's group shares).
GROUP_SHARE = {
    "O+": 0.36, "A+": 0.28, "B+": 0.20, "AB+": 0.06,
    "O-": 0.04, "A-": 0.03, "B-": 0.02, "AB-": 0.01,
}  # fmt: skip
#: Units issued on an average day, all groups together.
DAILY_TOTAL = 42.0
#: Monday=0 … Sunday=6.
WEEKDAY = [1.10, 1.05, 1.0, 0.95, 0.55, 0.85, 1.15]
#: Approximate Ramadan starts (30 days each); Eid al-Fitr follows.
RAMADAN = [date(2024, 3, 11), date(2025, 3, 1), date(2026, 2, 18), date(2027, 2, 8)]


def season_factor(day: date) -> float:
    factor = WEEKDAY[day.weekday()]
    if day.month in (6, 7, 8):
        factor *= 1.12
    for start in RAMADAN:
        if start <= day < start + timedelta(days=30):
            factor *= 0.85
        elif start + timedelta(days=30) <= day < start + timedelta(days=37):
            factor *= 1.25  # Eid holidays: travel and accidents
    return factor


def _poisson(rng: random.Random, lam: float) -> int:
    """Poisson sample (normal approximation above 30, Knuth below)."""
    if lam > 30:
        return max(0, round(rng.gauss(lam, math.sqrt(lam))))
    limit, k, p = math.exp(-lam), 0, 1.0
    while True:
        p *= rng.random()
        if p <= limit:
            return k
        k += 1


def daily_demand(end: date, days: int = 730, seed: int = 2026) -> dict[str, list[tuple[date, int]]]:
    """`days` days of history ending on `end` (inclusive), per group: [(day, units), ...]."""
    rng = random.Random(seed)  # noqa: S311 - synthetic data, not security
    start = end - timedelta(days=days - 1)
    series: dict[str, list[tuple[date, int]]] = {g: [] for g in GROUP_SHARE}
    for i in range(days):
        day = start + timedelta(days=i)
        trend = 1 + 0.08 * i / 365  # slow growth
        for group, share in GROUP_SHARE.items():
            series[group].append((day, _poisson(rng, DAILY_TOTAL * share * trend * season_factor(day))))
    return series
