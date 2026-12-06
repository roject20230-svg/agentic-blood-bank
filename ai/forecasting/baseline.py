"""Moving-average baseline (standard library only). Also the fallback when no model is trained.

The backend keeps an identical copy in backend/apps/ai_agents/forecasting.py
(Vercel cannot ship this folder); a CI test checks that both give the same numbers.
"""

from __future__ import annotations

from datetime import date, timedelta


def moving_average(history: list[tuple[date, int]], horizon: int) -> list[float]:
    """Next `horizon` days: the mean of the last 28 days, times that weekday's factor over the last 8 weeks."""
    if not history:
        return [0.0] * horizon
    recent = [u for _, u in history[-28:]]
    level = sum(recent) / len(recent)
    window = history[-56:]
    overall = sum(u for _, u in window) / len(window) or 1.0
    by_weekday: dict[int, list[int]] = {}
    for day, units in window:
        by_weekday.setdefault(day.weekday(), []).append(units)
    last_day = history[-1][0]
    out = []
    for step in range(1, horizon + 1):
        values = by_weekday.get((last_day + timedelta(days=step)).weekday())
        factor = (sum(values) / len(values)) / overall if values else 1.0
        out.append(round(level * factor, 3))
    return out
