import hmac

from django.conf import settings
from django.db import connection
from rest_framework.decorators import api_view, authentication_classes, permission_classes, throttle_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .jobs import run_daily


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    """GET /api/health/ — used by hosting checks and to wake the free server."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        db = "ok"
    except Exception:  # noqa: BLE001
        db = "down"
    return Response({"status": "ok", "database": db})


@api_view(["POST"])
@authentication_classes([])
@permission_classes([AllowAny])
@throttle_classes([])
def run_daily_jobs(request):
    """POST /api/jobs/run-daily/ — called once a day by GitHub Actions.

    Protected by a shared secret in the `X-Jobs-Token` header (JOBS_TOKEN env var).
    """
    token = request.headers.get("X-Jobs-Token", "")
    expected = settings.JOBS_TOKEN
    if not expected or not hmac.compare_digest(token, expected):
        return Response({"detail": "Forbidden"}, status=403)
    return Response({"status": "done", "report": run_daily()})
