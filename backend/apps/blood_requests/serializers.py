"""Request/response shapes for hospitals and urgent requests."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.reference import BloodGroup

from .models import Hospital, UrgentRequest


class LocalizedSerializer(serializers.Serializer):
    en = serializers.CharField()
    ar = serializers.CharField()


class HospitalSerializer(serializers.Serializer):
    """`{"id": "kasr-alainy", "name": {"en", "ar"}}` (frontend `Hospital`)."""

    id = serializers.CharField(source="slug")
    name = serializers.SerializerMethodField()

    def get_name(self, obj: Hospital) -> dict[str, str]:
        return {"en": obj.name_en, "ar": obj.name_ar}


class UrgentRequestCreateSerializer(serializers.Serializer):
    """Input of POST /api/urgent-requests/ (frontend `UrgentRequestInput`)."""

    hospital_id = serializers.SlugRelatedField(slug_field="slug", queryset=Hospital.objects.filter(is_active=True))
    ward = serializers.CharField(max_length=80)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices)
    component = serializers.ChoiceField(choices=UrgentRequest.Component.choices)
    units = serializers.IntegerField(min_value=1, max_value=UrgentRequest.MAX_UNITS)
    urgency = serializers.ChoiceField(choices=UrgentRequest.Urgency.choices)
    needed_by = serializers.DateTimeField()
    patient_ref = serializers.CharField(max_length=40)
    notes = serializers.CharField(max_length=1000, allow_blank=True, required=False, default="")
    contact_name = serializers.CharField(max_length=80)
    contact_phone = serializers.CharField(max_length=20)
    doctor_confirmed = serializers.BooleanField()


class UrgentRequestCreatedSerializer(serializers.Serializer):
    code = serializers.CharField()


class HistoryItemSerializer(serializers.Serializer):
    stage = serializers.CharField()
    at = serializers.DateTimeField()


class UrgentRequestStatusSerializer(serializers.Serializer):
    """Public live status (frontend `UrgentRequestStatus`). No contact or patient data."""

    code = serializers.CharField()
    hospital = serializers.SerializerMethodField()
    blood_group = serializers.CharField()
    component = serializers.CharField()
    urgency = serializers.CharField()
    units_requested = serializers.IntegerField(source="units")
    units_ready = serializers.IntegerField()
    stage = serializers.CharField()
    rejected = serializers.BooleanField()
    history = serializers.SerializerMethodField()
    updated_at = serializers.DateTimeField()

    def get_hospital(self, obj: UrgentRequest) -> dict[str, str]:
        return {"en": obj.hospital.name_en, "ar": obj.hospital.name_ar}

    @extend_schema_field(HistoryItemSerializer(many=True))
    def get_history(self, obj: UrgentRequest) -> list[dict[str, object]]:
        # Rejection is reported through `rejected`; the timeline shows stages only.
        events = [e for e in obj.events.all() if e.stage != "rejected"]
        return HistoryItemSerializer(events, many=True).data  # type: ignore[return-value]


class AdvanceSerializer(serializers.Serializer):
    units_ready = serializers.IntegerField(min_value=0, required=False)


class RejectSerializer(serializers.Serializer):
    note = serializers.CharField(max_length=500)
