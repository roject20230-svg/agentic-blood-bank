"""Shapes of the lab screens (S-40, S-41). No donor identity is ever included."""

from __future__ import annotations

from rest_framework import serializers

from apps.core.reference import BloodGroup

from .models import BloodUnit, ScreeningResult

MARKER_CHOICES = ScreeningResult.Marker.choices


class LabSummarySerializer(serializers.Serializer):
    waiting = serializers.IntegerField()
    oldest_waiting_days = serializers.IntegerField()
    tested_today = serializers.IntegerField()
    passed_today = serializers.IntegerField()
    discarded_today = serializers.IntegerField()


class QueueUnitSerializer(serializers.ModelSerializer):
    """A unit waiting for screening; `need` is "critical"/"low" when its group is short."""

    need = serializers.SerializerMethodField()

    class Meta:
        model = BloodUnit
        fields = ["unit_number", "blood_group", "component", "volume_ml", "collected_on", "expires_on", "need"]

    def get_need(self, obj: BloodUnit) -> str | None:
        return self.context.get("needs", {}).get(obj.blood_group)


class ScreeningResultSerializer(serializers.ModelSerializer):
    unit_number = serializers.CharField(source="unit.unit_number")
    component = serializers.CharField(source="unit.component")
    reactive_markers = serializers.ListField(child=serializers.CharField())
    recorded_at = serializers.DateTimeField(source="created_at")

    class Meta:
        model = ScreeningResult
        fields = [
            "unit_number",
            "component",
            *ScreeningResult.MARKERS,
            "confirmed_group",
            "decision",
            "discard_reason",
            "reactive_markers",
            "recorded_at",
        ]


class LabUnitSerializer(QueueUnitSerializer):
    """S-41 header: the unit, its status, and the result once recorded."""

    screening = ScreeningResultSerializer(allow_null=True, default=None)

    class Meta(QueueUnitSerializer.Meta):
        fields = [*QueueUnitSerializer.Meta.fields, "status", "screening"]


class ScreeningInputSerializer(serializers.Serializer):
    hiv = serializers.ChoiceField(choices=MARKER_CHOICES)
    hbv = serializers.ChoiceField(choices=MARKER_CHOICES)
    hcv = serializers.ChoiceField(choices=MARKER_CHOICES)
    syphilis = serializers.ChoiceField(choices=MARKER_CHOICES)
    malaria = serializers.ChoiceField(choices=MARKER_CHOICES)
    confirmed_group = serializers.ChoiceField(choices=BloodGroup.choices)
    decision = serializers.ChoiceField(choices=ScreeningResult.Decision.choices)
    discard_reason = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
