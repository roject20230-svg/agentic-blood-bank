"""Demand history and stored forecasts (S-51; AI-01…05).

Forecasts are computed once a day (run_daily / GitHub Actions) and stored here;
the admin screen only reads them, never computes on page load.
"""

from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.reference import BloodGroup


class DailyDemand(models.Model):
    """Units issued to hospitals per group per day: the series the forecasters learn from."""

    class Source(models.TextChoices):
        ISSUED = "issued", "Issued units"
        SYNTHETIC = "synthetic", "Synthetic (demo history)"

    day = models.DateField()
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    units = models.PositiveIntegerField()
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.ISSUED)

    class Meta:
        ordering = ["day", "blood_group"]
        constraints = [models.UniqueConstraint(fields=["day", "blood_group"], name="daily_demand_unique_day_group")]

    def __str__(self) -> str:
        return f"{self.day} {self.blood_group}: {self.units}"


class DemandForecast(models.Model):
    """One group's forecast made on `run_date`: units needed in the next 7 and 30 days."""

    class Model(models.TextChoices):
        MOVING_AVERAGE = "moving_average", "Moving average (fallback)"
        PROPHET = "prophet", "Prophet"
        XGBOOST = "xgboost", "XGBoost"

    run_date = models.DateField(db_index=True)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    next_7_days = models.DecimalField(max_digits=8, decimal_places=1)
    next_30_days = models.DecimalField(max_digits=8, decimal_places=1)
    model = models.CharField(max_length=20, choices=Model.choices)
    #: Backtest mean absolute error, units per day (empty when history is too short).
    mae = models.DecimalField(max_digits=8, decimal_places=3, null=True, blank=True)
    created_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-run_date", "blood_group"]
        constraints = [
            models.UniqueConstraint(fields=["run_date", "blood_group"], name="forecast_unique_run_group"),
            models.CheckConstraint(
                condition=Q(next_7_days__gte=0) & Q(next_30_days__gte=0), name="forecast_not_negative"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.run_date} {self.blood_group} ({self.model})"
