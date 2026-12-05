"""Response shapes of the platform endpoints (used for the OpenAPI docs)."""
from rest_framework import serializers


class HealthSerializer(serializers.Serializer):
    """Body of GET /api/health/."""

    status = serializers.CharField()
    database = serializers.ChoiceField(choices=["ok", "down"])
    demo = serializers.BooleanField(help_text="True when the deployment holds only synthetic demo data.")


class DailyJobsResultSerializer(serializers.Serializer):
    """Body of POST /api/jobs/run-daily/: one short line per job."""

    status = serializers.CharField()
    report = serializers.DictField(child=serializers.CharField())


class PublicStatsSerializer(serializers.Serializer):
    """Body of GET /api/stats/public/."""

    donors = serializers.IntegerField()
    units_this_year = serializers.IntegerField()
    mobile_units = serializers.IntegerField()
    hospitals = serializers.IntegerField()


class CompatibilityTableSerializer(serializers.Serializer):
    """Body of GET /api/compatibility/ (red-cell rule, from core/compatibility.py)."""

    groups = serializers.ListField(child=serializers.CharField())
    receive_from = serializers.DictField(child=serializers.ListField(child=serializers.CharField()))
    give_to = serializers.DictField(child=serializers.ListField(child=serializers.CharField()))
