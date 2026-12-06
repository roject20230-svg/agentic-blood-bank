"""Stock thresholds (available units) below which a group is critical / low.

Admins edit them per group on S-54 (StockThreshold); groups without a row use these defaults.
"""

from __future__ import annotations

CRITICAL_BELOW = 10
LOW_BELOW = 25


def thresholds() -> dict[str, tuple[int, int]]:
    """{group: (critical_below, low_below)} for every group that has its own levels."""
    from .models import StockThreshold

    return {t.blood_group: (t.critical_below, t.low_below) for t in StockThreshold.objects.all()}


def stock_status(available: int, levels: tuple[int, int] = (CRITICAL_BELOW, LOW_BELOW)) -> str:
    """critical | low | ok for a count of available units."""
    critical_below, low_below = levels
    if available < critical_below:
        return "critical"
    if available < low_below:
        return "low"
    return "ok"
