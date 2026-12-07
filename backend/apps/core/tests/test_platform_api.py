"""Tests for the platform endpoints: /api/health/ and /api/jobs/run-daily/."""
from __future__ import annotations

import pytest
from django.urls import reverse

pytestmark = pytest.mark.django_db


def test_health_is_public_and_reports_database(api_client):
    res = api_client.get(reverse("health"))
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "ok", "demo": False}


def test_health_reports_demo_mode(api_client, settings):
    settings.DEMO_MODE = True
    assert api_client.get(reverse("health")).json()["demo"] is True


def test_daily_jobs_reject_missing_or_wrong_token(api_client):
    url = reverse("run-daily-jobs")
    assert api_client.post(url).status_code == 403
    res = api_client.post(url, HTTP_X_JOBS_TOKEN="wrong")
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "permission_denied"


def test_daily_jobs_run_with_the_right_token(api_client):
    res = api_client.post(reverse("run-daily-jobs"), HTTP_X_JOBS_TOKEN="test-token")
    assert res.status_code == 200
    assert res.json()["status"] == "done"


def test_daily_jobs_are_locked_when_no_token_is_configured(api_client, settings):
    settings.JOBS_TOKEN = ""
    res = api_client.post(reverse("run-daily-jobs"), HTTP_X_JOBS_TOKEN="")
    assert res.status_code == 403


def test_api_docs_schema_is_generated(api_client):
    assert api_client.get(reverse("schema")).status_code == 200


def test_migrate_endpoint_needs_the_token_and_is_safe_to_repeat(api_client):
    url = reverse("jobs-migrate")
    assert api_client.post(url, HTTP_X_JOBS_TOKEN="wrong").status_code == 403
    res = api_client.post(url, HTTP_X_JOBS_TOKEN="test-token")
    assert res.status_code == 200
    assert res.json()["status"] == "done"
    assert any("No migrations to apply" in line for line in res.json()["output"])
