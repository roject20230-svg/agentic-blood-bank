"""Request/response shapes for hospitals and urgent requests."""
from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.reference import BloodGroup
from apps.inventory.serializers import BloodUnitSerializer

from .models import Hospital, HospitalRequest, UrgentRequest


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


class UrgentRequestStaffSerializer(serializers.ModelSerializer):
    """Urgent request as staff see it: includes the hospital contact (to verify by phone)."""

    hospital = serializers.SerializerMethodField()
    hospital_request_code = serializers.CharField(source="hospital_request.code", default=None)

    class Meta:
        model = UrgentRequest
        fields = [
            "code",
            "hospital",
            "ward",
            "blood_group",
            "component",
            "units",
            "units_ready",
            "urgency",
            "needed_by",
            "patient_ref",
            "notes",
            "contact_name",
            "contact_phone",
            "stage",
            "rejected",
            "hospital_request_code",
            "created_at",
        ]

    def get_hospital(self, obj: UrgentRequest) -> dict[str, str]:
        return {"en": obj.hospital.name_en, "ar": obj.hospital.name_ar}


class HospitalRequestSerializer(serializers.ModelSerializer):
    """A request in the processing queue."""

    hospital = serializers.SerializerMethodField()
    reserved_count = serializers.SerializerMethodField()
    requested_by = serializers.StringRelatedField()
    source_urgent_code = serializers.CharField(source="source_urgent.code", default=None)

    class Meta:
        model = HospitalRequest
        fields = [
            "code",
            "hospital",
            "blood_group",
            "component",
            "units",
            "reserved_count",
            "urgency",
            "needed_by",
            "patient_ref",
            "notes",
            "status",
            "reject_reason",
            "requested_by",
            "source_urgent_code",
            "issued_at",
            "created_at",
        ]

    def get_hospital(self, obj: HospitalRequest) -> dict[str, str]:
        return {"en": obj.hospital.name_en, "ar": obj.hospital.name_ar}

    def get_reserved_count(self, obj: HospitalRequest) -> int:
        return obj.reserved_units.count()


class HospitalRequestDetailSerializer(HospitalRequestSerializer):
    reserved_units = BloodUnitSerializer(many=True, read_only=True)

    class Meta(HospitalRequestSerializer.Meta):
        fields = [*HospitalRequestSerializer.Meta.fields, "reserved_units"]


class HospitalRequestProcessingSerializer(HospitalRequestDetailSerializer):
    """Detail + FEFO suggestions for the units still missing (response of every processing action)."""

    suggested_units = BloodUnitSerializer(many=True, read_only=True)

    class Meta(HospitalRequestDetailSerializer.Meta):
        fields = [*HospitalRequestDetailSerializer.Meta.fields, "suggested_units"]


class UnitIdsSerializer(serializers.Serializer):
    unit_ids = serializers.ListField(child=serializers.IntegerField(), min_length=1, max_length=10)


class OptionalUnitIdsSerializer(serializers.Serializer):
    unit_ids = serializers.ListField(child=serializers.IntegerField(), required=False)
