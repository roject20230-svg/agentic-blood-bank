"""Request/response shapes for donor registration and the eligibility check."""
from datetime import date, timedelta

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from apps.core.reference import GOVERNORATES, BloodGroup
from apps.inventory.models import Component
from apps.inventory.serializers import BloodUnitSerializer

from .eligibility import CONDITIONS, RECENT_EVENTS
from .models import Donation, Donor


class DonorRegistrationSerializer(serializers.Serializer):
    """Input of POST /api/donors/register/ (matches the frontend DonorRegistration type)."""

    full_name = serializers.CharField(min_length=6, max_length=150)
    national_id = serializers.CharField(max_length=20)
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(allow_blank=True, required=False, default="")
    sex = serializers.ChoiceField(choices=Donor.Sex.choices)
    governorate = serializers.ChoiceField(choices=GOVERNORATES)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices, allow_null=True, required=False, default=None)
    channel = serializers.ChoiceField(choices=Donor.Channel.choices)
    consent_messages = serializers.BooleanField()
    username = serializers.RegexField(r"^[A-Za-z0-9_.]{3,150}$")
    password = serializers.CharField(write_only=True, max_length=128, trim_whitespace=False)


class DonorRegisteredSerializer(serializers.Serializer):
    donor_code = serializers.CharField()


class EligibilityAnswersSerializer(serializers.Serializer):
    """Input of POST /api/eligibility/check/ (anonymous, not stored)."""

    age = serializers.IntegerField(min_value=0, max_value=120)
    weight_kg = serializers.FloatField(min_value=0, max_value=400)
    last_donation = serializers.DateField(allow_null=True)
    sex = serializers.ChoiceField(choices=["male", "female"], allow_null=True, required=False, default=None)
    feels_well = serializers.BooleanField()
    antibiotics_last_7_days = serializers.BooleanField()
    recent = serializers.ListField(child=serializers.ChoiceField(choices=RECENT_EVENTS), max_length=4)
    conditions = serializers.ListField(child=serializers.ChoiceField(choices=CONDITIONS), max_length=5)


class EligibilityResultSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["eligible", "temporary", "ineligible"])
    reasons = serializers.ListField(child=serializers.CharField())
    next_eligible_date = serializers.DateField(allow_null=True)


class StaffDonorRegistrationSerializer(serializers.Serializer):
    """Input of POST /api/donors/ (staff, walk-in donor). No login fields; consent may be declined."""

    full_name = serializers.CharField(min_length=6, max_length=150)
    national_id = serializers.CharField(max_length=20)
    phone = serializers.CharField(max_length=20)
    email = serializers.EmailField(allow_blank=True, required=False, default="")
    sex = serializers.ChoiceField(choices=Donor.Sex.choices)
    governorate = serializers.ChoiceField(choices=GOVERNORATES)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices, allow_null=True, required=False, default=None)
    channel = serializers.ChoiceField(choices=Donor.Channel.choices)
    consent_messages = serializers.BooleanField()


class NationalIdLookupSerializer(serializers.Serializer):
    national_id = serializers.CharField(max_length=20)


class LookupResultSerializer(serializers.Serializer):
    found = serializers.BooleanField()
    donor = serializers.DictField(allow_null=True)


def next_eligible(last: date | None) -> date | None:
    return last + timedelta(days=90) if last else None


class DonorListSerializer(serializers.ModelSerializer):
    """A donor row for staff. Only the masked national ID is ever returned."""

    full_name = serializers.SerializerMethodField()
    phone = serializers.CharField(source="user.phone")
    email = serializers.CharField(source="user.email")
    last_donation = serializers.DateField(read_only=True)
    donations_count = serializers.IntegerField(read_only=True)
    next_eligible_date = serializers.SerializerMethodField()

    class Meta:
        model = Donor
        fields = [
            "donor_code",
            "full_name",
            "phone",
            "email",
            "masked_national_id",
            "blood_group",
            "sex",
            "governorate",
            "channel",
            "consent_messages",
            "last_donation",
            "donations_count",
            "next_eligible_date",
            "created_at",
        ]

    def get_full_name(self, obj: Donor) -> str:
        return obj.user.get_full_name()

    def get_next_eligible_date(self, obj: Donor) -> date | None:
        return next_eligible(getattr(obj, "last_donation", None))


class DonationSerializer(serializers.ModelSerializer):
    unit = BloodUnitSerializer(read_only=True)

    class Meta:
        model = Donation
        fields = ["id", "donated_on", "place_label", "volume_ml", "unit"]


class DonorDetailSerializer(DonorListSerializer):
    donations = serializers.SerializerMethodField()

    class Meta(DonorListSerializer.Meta):
        fields = [*DonorListSerializer.Meta.fields, "donations"]

    @extend_schema_field(DonationSerializer(many=True))
    def get_donations(self, obj: Donor) -> list[dict[str, object]]:
        return DonationSerializer(obj.donations.select_related("unit").order_by("-donated_on"), many=True).data  # type: ignore[return-value]


class RecordDonationSerializer(serializers.Serializer):
    """Input of POST /api/donations/."""

    donor_code = serializers.CharField(max_length=12)
    donated_on = serializers.DateField(required=False)
    place_label = serializers.CharField(max_length=120)
    volume_ml = serializers.IntegerField(min_value=1, max_value=1000, default=450)
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices, allow_null=True, required=False, default=None)
    component = serializers.ChoiceField(choices=Component.choices, default=Component.WHOLE)
    health_check_confirmed = serializers.BooleanField()
