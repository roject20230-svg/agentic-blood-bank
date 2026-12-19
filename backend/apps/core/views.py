"""Platform endpoints: health check and the daily-jobs trigger.

Why it exists: hosting needs a cheap health URL (also used to wake the free
Render server), and GitHub Actions cron needs one protected URL to run the
daily jobs in production.
"""
from __future__ import annotations

from django.conf import settings
from django.utils import timezone
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasJobsToken, IsPublic, IsStaff
from apps.core.http import edge_cached

from .compatibility import red_cell_table
from .dashboards import staff_today
from .jobs import run_daily
from .selectors import database_is_up
from .serializers import (
    CompatibilityTableSerializer,
    DailyJobsResultSerializer,
    HealthSerializer,
    PublicStatsSerializer,
)
from .stats import public_stats


class HealthView(APIView):
    """GET /api/health/ — `{"status": "ok", "database": "ok" | "down", "demo": bool}`."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []  # hosting probes call it often; it is cheap

    @extend_schema(responses={200: HealthSerializer}, tags=["platform"])
    def get(self, request: Request) -> Response:
        """Report API and database status."""
        return Response(
            {"status": "ok", "database": "ok" if database_is_up() else "down", "demo": settings.DEMO_MODE}
        )


class RunDailyJobsView(APIView):
    """POST /api/jobs/run-daily/ — called once a day by GitHub Actions with `X-Jobs-Token`."""

    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=None, responses={200: DailyJobsResultSerializer}, tags=["platform"])
    def post(self, request: Request) -> Response:
        """Run every daily job and return their short report."""
        return Response({"status": "done", "report": run_daily()})


class MigrateView(APIView):
    """POST /api/jobs/migrate/ — apply new database migrations on the hosted database.

    Called by GitHub Actions after a deploy (.github/workflows/migrate.yml) with `X-Jobs-Token`,
    so nobody needs the production DATABASE_URL on a laptop. Safe to call again: Django only
    applies migrations that are not applied yet.
    """

    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=None, responses={200: OpenApiTypes.OBJECT}, tags=["platform"])
    def post(self, request: Request) -> Response:
        """Run `manage.py migrate` and return its output."""
        from io import StringIO

        from django.core.management import call_command

        output = StringIO()
        call_command("migrate", interactive=False, stdout=output, verbosity=1)
        lines = [line for line in output.getvalue().splitlines() if line.strip()]
        # Demo passwords from DEMO_PASSWORDS_JSON (if set); only the count is returned, never a value.
        from apps.accounts.demo_passwords import apply_demo_passwords
        from apps.accounts.models import User

        return Response({"status": "done", "output": lines[-30:], "demo_passwords_set": apply_demo_passwords(User)})


class PublicStatsView(APIView):
    """GET /api/stats/public/ — anonymous counts for the home page stats band."""

    permission_classes = [IsPublic]

    @extend_schema(responses={200: PublicStatsSerializer}, tags=["platform"])
    def get(self, request: Request) -> Response:
        """Return the four public numbers."""
        return edge_cached(Response(public_stats(today=timezone.localdate())), seconds=300)


class StaffTodayView(APIView):
    """GET /api/dashboard/staff/ — the S-30 "today" work queue in one request."""

    permission_classes = [IsStaff]

    @extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["dashboards"])
    def get(self, request: Request) -> Response:
        """Counts and short lists for the staff home screen."""
        return Response(staff_today(today=timezone.localdate()))


class CompatibilityView(APIView):
    """GET /api/compatibility/ — the red-cell ABO/Rh table for the public home page widget.

    Single source of truth: the same rule the inventory and outreach use
    (core/compatibility.py). Static, so browsers and CDNs may cache it for a day.
    """

    permission_classes = [IsPublic]

    @extend_schema(responses={200: CompatibilityTableSerializer}, tags=["platform"])
    def get(self, request: Request) -> Response:
        """Return, for each group, who it can receive red cells from and give them to."""
        response = Response(red_cell_table())
        response["Cache-Control"] = "public, max-age=86400"
        return edge_cached(response, seconds=86400, stale_seconds=86400)
