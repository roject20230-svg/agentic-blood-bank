"""Response shapes of the platform endpoints (used for the OpenAPI docs)."""
from rest_framework import serializers


class HealthSerializer(serializers.Serializer):
    """Body of GET /api/health/."""

    status = serializers.CharField()
    database = serializers.ChoiceField(choices=["ok", "down"])


class DailyJobsResultSerializer(serializers.Serializer):
    """Body of POST /api/jobs/run-daily/: one short line per job."""

    status = serializers.CharField()
    report = serializers.DictField(child=serializers.CharField())
