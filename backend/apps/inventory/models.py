"""Blood stock summary per group.

Phase 3 keeps one row per blood group with the number of available units,
updated by staff (admin) or the seed command. The inventory sprint will
compute it from individual BloodUnit rows (FR-21/22); the public API that
reads it (GET /api/stock/needs/) will not change.
"""
from __future__ import annotations

from django.db import models

from apps.core.models import TimeStampedModel
from apps.core.reference import BloodGroup


class StockLevel(TimeStampedModel):
    """Available units of one blood group, and the derived status."""

    #: Below these counts a group is shown as critical / low on the public site.
    CRITICAL_BELOW = 10
    LOW_BELOW = 25

    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, unique=True)
    units_available = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["units_available"]

    def __str__(self) -> str:
        return f"{self.blood_group}: {self.units_available}"

    @property
    def status(self) -> str:
        """critical | low | ok (the frontend `BloodStatus`)."""
        if self.units_available < self.CRITICAL_BELOW:
            return "critical"
        if self.units_available < self.LOW_BELOW:
            return "low"
        return "ok"
