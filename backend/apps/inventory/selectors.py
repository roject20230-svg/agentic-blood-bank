"""Read queries for stock."""
from __future__ import annotations

from .models import StockLevel


def blood_needs() -> list[StockLevel]:
    """Groups that are critical or low, most urgent first (public hero card)."""
    levels = StockLevel.objects.filter(units_available__lt=StockLevel.LOW_BELOW).order_by("units_available")
    return list(levels)
