"""Forecast storage and the moving-average fallback (S-51).

`moving_average` mirrors ai/forecasting/baseline.py exactly (the API server cannot
ship the ai/ folder or Prophet); test_forecasting.py checks that both agree.
Prophet/XGBoost forecasts arrive from GitHub Actions through POST /api/jobs/forecasts/.
"""

from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Count, Max
from django.db.models.functions import TruncDate

from apps.core.reference import BloodGroup
from apps.core.services import BaseService
from apps.inventory.models import BloodUnit

from .models import DailyDemand, DemandForecast

#: History the forecasters receive.
HISTORY_DAYS = 730


class AuditAction:
    FORECASTS_STORED = "forecast.stored"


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


def backtest_mae(history: list[tuple[date, int]], holdout: int = 30) -> float | None:
    """MAE of the baseline on the last `holdout` days (None when history is too short)."""
    if len(history) < holdout + 28:
        return None
    train, test = history[:-holdout], history[-holdout:]
    predicted = moving_average(train, holdout)
    return sum(abs(p - u) for p, (_, u) in zip(predicted, test, strict=True)) / holdout


def record_demand(day: date) -> int:
    """Store the units issued on `day` per group (a day with none is stored as 0). Returns rows written."""
    issued = dict(
        BloodUnit.objects.filter(status=BloodUnit.Status.ISSUED, issued_at__isnull=False)
        .annotate(day=TruncDate("issued_at"))
        .filter(day=day)
        .values_list("blood_group")
        .annotate(n=Count("pk"))
    )
    for group in BloodGroup.values:
        DailyDemand.objects.update_or_create(
            day=day, blood_group=group, defaults={"units": issued.get(group, 0), "source": DailyDemand.Source.ISSUED}
        )
    return len(BloodGroup.values)


def demand_history(today: date, days: int = HISTORY_DAYS) -> dict[str, list[tuple[date, int]]]:
    """Per group, [(day, units)] up to yesterday, oldest first; missing days count as 0."""
    start = today - timedelta(days=days)
    stored = {
        (row.blood_group, row.day): row.units
        for row in DailyDemand.objects.filter(day__gte=start, day__lt=today).only("blood_group", "day", "units")
    }
    if not stored:
        return {g: [] for g in BloodGroup.values}
    first = min(day for _, day in stored)
    span = (today - first).days
    return {
        g: [(first + timedelta(days=i), stored.get((g, first + timedelta(days=i)), 0)) for i in range(span)]
        for g in BloodGroup.values
    }


class ForecastService(BaseService):
    """Write the day's forecasts (one row per group; a later run the same day replaces it)."""

    @transaction.atomic
    def store(self, rows: list[dict[str, object]], *, run_date: date) -> int:
        for row in rows:
            mae = row.get("mae")
            DemandForecast.objects.update_or_create(
                run_date=run_date,
                blood_group=row["blood_group"],
                defaults={
                    "next_7_days": Decimal(str(row["next_7_days"])),
                    "next_30_days": Decimal(str(row["next_30_days"])),
                    "model": row["model"],
                    "mae": None if mae is None else Decimal(str(mae)),
                },
            )
        models = sorted({str(r["model"]) for r in rows})
        self.audit(AuditAction.FORECASTS_STORED, target="forecast", run_date=run_date.isoformat(), models=models)
        return len(rows)

    def baseline(self, today: date) -> int:
        """run_daily(): the moving-average forecast for every group, unless a trained model already ran today."""
        trained = DemandForecast.objects.filter(run_date=today).exclude(model=DemandForecast.Model.MOVING_AVERAGE)
        if trained.exists():
            return 0
        rows = []
        for group, history in demand_history(today).items():
            daily = moving_average(history, 30)
            mae = backtest_mae(history)
            rows.append(
                {
                    "blood_group": group,
                    "next_7_days": round(sum(daily[:7]), 1),
                    "next_30_days": round(sum(daily), 1),
                    "model": DemandForecast.Model.MOVING_AVERAGE,
                    "mae": None if mae is None else round(mae, 3),
                }
            )
        return self.store(rows, run_date=today)


def latest_forecasts() -> list[DemandForecast]:
    """The newest run's rows, all groups."""
    last = DemandForecast.objects.aggregate(last=Max("run_date"))["last"]
    return list(DemandForecast.objects.filter(run_date=last)) if last else []


def recent_demand(today: date, days: int = 30) -> dict[str, int]:
    """Units issued per group over the last `days` days (shown beside the forecast)."""
    rows = DailyDemand.objects.filter(day__gte=today - timedelta(days=days), day__lt=today).values_list(
        "blood_group", "units"
    )
    totals = dict.fromkeys(BloodGroup.values, 0)
    for group, units in rows:
        totals[group] += units
    return totals
