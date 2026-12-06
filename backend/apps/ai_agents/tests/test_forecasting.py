"""Forecasts (S-51): baseline in run_daily, trained model from GitHub Actions, admin reads stored rows."""

from __future__ import annotations

import importlib.util
from datetime import date, timedelta
from pathlib import Path

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.ai_agents import forecasting
from apps.ai_agents.models import DailyDemand, DemandForecast
from apps.core.jobs import run_daily

pytestmark = pytest.mark.django_db
AI = Path(__file__).resolve().parents[4] / "ai"


def _load(relative: str):
    spec = importlib.util.spec_from_file_location(relative.replace("/", "_"), AI / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _history(days: int = 120) -> None:
    start = timezone.localdate() - timedelta(days=days)
    DailyDemand.objects.bulk_create(
        DailyDemand(day=start + timedelta(days=i), blood_group=g, units=(i % 7) + 2)
        for i in range(days)
        for g in ("O+", "A-")
    )


@pytest.mark.skipif(not AI.exists(), reason="ai/ folder not present")
def test_backend_baseline_matches_the_ai_folder():
    baseline = _load("forecasting/baseline.py")
    demand = _load("data/synthetic_demand.py")
    for series in demand.daily_demand(end=date(2026, 6, 30), days=200).values():
        assert forecasting.moving_average(series, 30) == baseline.moving_average(series, 30)


def test_run_daily_stores_baseline_forecasts(settings):
    _history()
    report = run_daily()
    assert "baseline forecast" in report["forecast_demand"]
    row = DemandForecast.objects.get(run_date=timezone.localdate(), blood_group="O+")
    assert row.model == "moving_average" and row.mae is not None and row.next_7_days > 0
    assert DemandForecast.objects.filter(run_date=timezone.localdate()).count() == 8


def test_trained_forecasts_replace_the_baseline_and_are_kept(api_client, settings):
    settings.JOBS_TOKEN = "s3cret"
    _history()
    forecasting.ForecastService().baseline(timezone.localdate())
    headers = {"HTTP_X_JOBS_TOKEN": "s3cret"}
    history = api_client.get(reverse("jobs-demand-history"), **headers).json()
    assert len(history["groups"]["O+"]) == 120
    rows = [{"blood_group": "O+", "next_7_days": 40.5, "next_30_days": 170, "model": "prophet", "mae": 1.2}]
    res = api_client.post(reverse("jobs-forecasts"), {"forecasts": rows}, format="json", **headers)
    assert res.status_code == 200
    assert DemandForecast.objects.get(blood_group="O+", run_date=timezone.localdate()).model == "prophet"
    # A later run_daily() the same day keeps the trained model's forecast.
    assert forecasting.ForecastService().baseline(timezone.localdate()) == 0


def test_job_endpoints_need_the_token(api_client, settings):
    settings.JOBS_TOKEN = "s3cret"
    assert api_client.get(reverse("jobs-demand-history")).status_code in (401, 403)
    assert api_client.post(reverse("jobs-forecasts"), {}, format="json", HTTP_X_JOBS_TOKEN="bad").status_code in (
        401,
        403,
    )


def test_admin_reads_stored_forecasts_only(auth_client):
    client, _ = auth_client(role="admin")
    assert client.get(reverse("admin-forecasts")).json()["run_date"] is None  # nothing computed on page load
    _history()
    forecasting.ForecastService().baseline(timezone.localdate())
    body = client.get(reverse("admin-forecasts")).json()
    assert body["model"] == "moving_average" and len(body["rows"]) == 8 and body["mean_mae"] is not None


def test_record_demand_counts_issued_units(make_blood_unit, make_hospital):
    from apps.blood_requests.processing import RequestProcessingService

    service = RequestProcessingService()
    request = service.create(
        hospital=make_hospital("kasr-alainy"),
        blood_group="AB+",
        component="rbc",
        units=1,
        urgency="planned",
        needed_by=timezone.now() + timedelta(days=1),
        patient_ref="KA-1",
    )
    unit = make_blood_unit("AB+")
    service.reserve(request, unit_ids=[unit.pk])
    service.issue(request)
    forecasting.record_demand(timezone.localdate())
    assert DailyDemand.objects.get(day=timezone.localdate(), blood_group="AB+").units == 1
    assert DailyDemand.objects.filter(day=timezone.localdate()).count() == 8
