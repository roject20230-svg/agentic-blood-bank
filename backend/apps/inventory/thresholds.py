"""Stock thresholds (available units) below which a group is critical / low.

Admin settings (S-55) will make these editable; until then these defaults apply.
"""
CRITICAL_BELOW = 10
LOW_BELOW = 25


def stock_status(available: int) -> str:
    """critical | low | ok for a count of available units."""
    if available < CRITICAL_BELOW:
        return "critical"
    if available < LOW_BELOW:
        return "low"
    return "ok"
