"""Request/response shapes for places and van verification (validation only)."""
from rest_framework import serializers

from .models import VAN_CODE_PATTERN, MobileUnit, UnitVisit, VanReport


class LocalizedSerializer(serializers.Serializer):
    """`{"en": "...", "ar": "..."}`."""

    en = serializers.CharField()
    ar = serializers.CharField()


class PlaceSerializer(serializers.Serializer):
    """A centre or a mobile-unit visit, matching the frontend `Place` type."""

    id = serializers.CharField()
    kind = serializers.ChoiceField(choices=["centre", "mobile"])
    code = serializers.CharField(allow_null=True)
    name = LocalizedSerializer()
    address = LocalizedSerializer()
    governorate = serializers.CharField()
    lat = serializers.FloatField()
    lng = serializers.FloatField()
    opens = serializers.CharField(allow_blank=True)
    closes = serializers.CharField(allow_blank=True)
    date = serializers.DateField(allow_null=True)
    type = serializers.ChoiceField(choices=["main_centre", "regional_centre", "red_crescent", "mobile_van"])
    phone = serializers.CharField(allow_blank=True)
    source_url = serializers.CharField(allow_blank=True)
    is_demo = serializers.BooleanField()
    coords_precision = serializers.ChoiceField(choices=["exact", "geocoded", "approximate_city"])
    maps_url = serializers.CharField()
    needs = serializers.ListField(child=serializers.CharField())


class VerifyQuerySerializer(serializers.Serializer):
    """?code=BB-MU-014 (case and spaces are forgiven)."""

    code = serializers.RegexField(VAN_CODE_PATTERN)

    def to_internal_value(self, data):  # type: ignore[no-untyped-def]
        """Normalise before validating: users type 'bb-mu-014 '."""
        raw = data.get("code", "") if hasattr(data, "get") else ""
        return super().to_internal_value({"code": "".join(str(raw).split()).upper()})


class VerifiedVanSerializer(serializers.Serializer):
    """Details shown for an official van (FR-42)."""

    code = serializers.CharField()
    plate = serializers.CharField()
    team_leader = LocalizedSerializer()
    valid_until = serializers.DateField()
    #: Synthetic demo van: the page says so clearly.
    is_demo = serializers.BooleanField()
    next_visit = PlaceSerializer(allow_null=True)


class VerificationSerializer(serializers.Serializer):
    """Response of GET /api/mobile-units/verify/."""

    status = serializers.ChoiceField(choices=["verified", "not_registered"])
    code = serializers.CharField()
    van = VerifiedVanSerializer(allow_null=True)


class VanReportCreateSerializer(serializers.Serializer):
    """Input of POST /api/van-reports/."""

    code = serializers.CharField(max_length=40, allow_blank=True, required=False, default="")
    location = serializers.CharField(min_length=3, max_length=200)
    details = serializers.CharField(min_length=10, max_length=2000)
    phone = serializers.CharField(max_length=20, allow_blank=True, required=False, default="")


class VanReportReceiptSerializer(serializers.Serializer):
    reference = serializers.CharField()


class VanReportSerializer(serializers.ModelSerializer):
    """A report as staff see it (FR-44)."""

    reviewed_by = serializers.StringRelatedField()

    class Meta:
        model = VanReport
        fields = [
            "id",
            "reference",
            "reported_code",
            "location",
            "details",
            "phone",
            "status",
            "staff_note",
            "reviewed_by",
            "reviewed_at",
            "created_at",
        ]
        read_only_fields = fields


class VanReportReviewSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=[VanReport.Status.REVIEWED, VanReport.Status.DISMISSED])
    note = serializers.CharField(max_length=2000, allow_blank=True, required=False, default="")


class MobileUnitSerializer(serializers.ModelSerializer):
    """A van in the registry (staff)."""

    upcoming_visits = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = MobileUnit
        fields = [
            "id",
            "code",
            "plate",
            "team_leader_en",
            "team_leader_ar",
            "registration_valid_until",
            "is_active",
            "is_demo",
            "governorate",
            "upcoming_visits",
        ]
        read_only_fields = ["is_demo"]
        extra_kwargs = {"code": {"validators": []}}  # uniqueness answered by the service (409)


class UnitVisitSerializer(serializers.ModelSerializer):
    """A scheduled visit (staff). `unit` is the van code."""

    unit = serializers.SlugRelatedField(slug_field="code", queryset=MobileUnit.objects.all())

    class Meta:
        model = UnitVisit
        fields = [
            "id",
            "unit",
            "date",
            "opens",
            "closes",
            "name_en",
            "name_ar",
            "address_en",
            "address_ar",
            "governorate",
            "latitude",
            "longitude",
        ]
        validators: list[object] = []  # clash and date rules live in MobileUnitService
