import pytest
from django.urls import reverse
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_health_is_public():
    res = APIClient().get(reverse("health"))
    assert res.status_code == 200
    assert res.json()["database"] == "ok"


@pytest.mark.django_db
def test_daily_jobs_need_token():
    client = APIClient()
    assert client.post(reverse("run-daily-jobs")).status_code == 403
    ok = client.post(reverse("run-daily-jobs"), HTTP_X_JOBS_TOKEN="test-token")  # noqa: S106
    assert ok.status_code == 200


@pytest.mark.django_db
def test_me_requires_login():
    assert APIClient().get(reverse("me")).status_code == 401
