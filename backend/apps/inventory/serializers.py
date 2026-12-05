"""Shapes for stock and units."""
from rest_framework import serializers

from .models import BloodUnit


class BloodNeedSerializer(serializers.Serializer):
    """`{"group": "O-", "status": "critical"}` (frontend `BloodNeed`)."""

    group = serializers.CharField(source="blood_group")
    status = serializers.CharField()


class StockRowSerializer(serializers.Serializer):
    blood_group = serializers.CharField()
    available = serializers.IntegerField()
    by_component = serializers.DictField(child=serializers.IntegerField())
    status = serializers.CharField()


class BloodUnitSerializer(serializers.ModelSerializer):
    """A unit as staff see it (no donor personal data beyond the donor code)."""

    donor_code = serializers.CharField(source="donation.donor.donor_code", default=None)
    request_code = serializers.CharField(source="reserved_for.code", default=None)

    class Meta:
        model = BloodUnit
        fields = [
            "id",
            "unit_number",
            "blood_group",
            "component",
            "volume_ml",
            "collected_on",
            "expires_on",
            "status",
            "donor_code",
            "request_code",
            "discard_reason",
        ]
        read_only_fields = fields


class DiscardSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=200)
