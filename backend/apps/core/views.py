"""Platform endpoints: health check and the daily-jobs trigger.

Why it exists: hosting needs a cheap health URL (also used to wake the free
Render server), and GitHub Actions cron needs one protected URL to run the
daily jobs in production.
"""
from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasJobsToken, IsPublic

from .jobs import run_daily
from .selectors import database_is_up
from .serializers import DailyJobsResultSerializer, HealthSerializer


class HealthView(APIView):
    """GET /api/health/ — `{"status": "ok", "database": "ok" | "down"}`."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []  # hosting probes call it often; it is cheap

    @extend_schema(responses={200: HealthSerializer}, tags=["platform"])
    def get(self, request: Request) -> Response:
        """Report API and database status."""
        return Response({"status": "ok", "database": "ok" if database_is_up() else "down"})


class RunDailyJobsView(APIView):
    """POST /api/jobs/run-daily/ — called once a day by GitHub Actions with `X-Jobs-Token`."""

    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=None, responses={200: DailyJobsResultSerializer}, tags=["platform"])
    def post(self, request: Request) -> Response:
        """Run every daily job and return their short report."""
        return Response({"status": "done", "report": run_daily()})
