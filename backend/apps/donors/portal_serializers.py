"""Shapes of the donor dashboard (S-10…S-12). Only the donor's own data; no patient data."""

from __future__ import annotations

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.places.serializers import PlaceSerializer

from .models import ConsentRecord, Donation, Donor
from .portal import MAX_PAUSE_DAYS, certificate_number, localized_place, place_names


class GroupAlertSerializer(serializers.Serializer):
    blood_group = serializers.CharField()
    status = serializers.ChoiceField(choices=["critical", "low"])
    #: True when the needed group is exactly the donor's group.
    exact = serializers.BooleanField()


class DonorHomeSerializer(serializers.Serializer):
    first_name = serializers.CharField()
    donor_code = serializers.CharField()
    blood_group = serializers.CharField(allow_null=True)
    eligible = serializers.BooleanField()
    last_donation = serializers.DateField(allow_null=True)
    next_eligible_date = serializers.DateField(allow_null=True)
    days_left = serializers.IntegerField()
    donations_count = serializers.IntegerField()
    total_volume_ml = serializers.IntegerField()
    alerts_active = serializers.BooleanField()
    alerts = GroupAlertSerializer(many=True)
    places = PlaceSerializer(many=True)


class OwnDonationSerializer(serializers.ModelSerializer):
    certificate_no = serializers.SerializerMethodField()
    #: {"en": ..., "ar": ...} so each language shows the place in its own words.
    place = serializers.SerializerMethodField()

    class Meta:
        model = Donation
        fields = ["id", "donated_on", "place", "volume_ml", "certificate_no"]

    @extend_schema_field({"type": "object", "properties": {"en": {"type": "string"}, "ar": {"type": "string"}}})
    def get_place(self, obj: Donation) -> dict[str, str]:
        # One lookup per response, shared by every row of a list.
        if "_place_names" not in self.context:
            self.context["_place_names"] = place_names()
        return localized_place(obj.place_label, self.context["_place_names"])

    def get_certificate_no(self, obj: Donation) -> str:
        return certificate_number(obj)


class CertificateSerializer(OwnDonationSerializer):
    """S-11 certificate: the donor's name, code and group plus the donation."""

    donor_name = serializers.SerializerMethodField()
    donor_code = serializers.CharField(source="donor.donor_code")
    blood_group = serializers.CharField(source="donor.blood_group")

    class Meta(OwnDonationSerializer.Meta):
        fields = [*OwnDonationSerializer.Meta.fields, "donor_name", "donor_code", "blood_group"]

    def get_donor_name(self, obj: Donation) -> str:
        return obj.donor.user.get_full_name() or obj.donor.user.username


class ConsentRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = ConsentRecord
        fields = ["consent_messages", "notify_whatsapp", "notify_email", "source", "recorded_at"]


class PreferencesSerializer(serializers.ModelSerializer):
    """S-12 read shape (with the last consent changes)."""

    has_email = serializers.SerializerMethodField()
    history = serializers.SerializerMethodField()
    max_pause_days = serializers.SerializerMethodField()

    class Meta:
        model = Donor
        fields = [
            "notify_whatsapp",
            "notify_email",
            "quiet_start",
            "quiet_end",
            "paused_until",
            "consent_messages",
            "consent_updated_at",
            "latitude",
            "longitude",
            "has_email",
            "max_pause_days",
            "history",
        ]

    def get_has_email(self, obj: Donor) -> bool:
        return bool(obj.user.email)

    def get_max_pause_days(self, obj: Donor) -> int:
        return MAX_PAUSE_DAYS

    def get_history(self, obj: Donor) -> list[dict[str, object]]:
        return ConsentRecordSerializer(obj.consent_records.all()[:5], many=True).data  # type: ignore[return-value]


class PreferencesUpdateSerializer(serializers.Serializer):
    """S-12 PATCH input; every field optional."""

    notify_whatsapp = serializers.BooleanField(required=False)
    notify_email = serializers.BooleanField(required=False)
    quiet_start = serializers.TimeField(required=False, allow_null=True)
    quiet_end = serializers.TimeField(required=False, allow_null=True)
    clear_quiet_hours = serializers.BooleanField(required=False, default=False)
    paused_until = serializers.DateField(required=False, allow_null=True)
    resume = serializers.BooleanField(required=False, default=False)
    consent_messages = serializers.BooleanField(required=False)
