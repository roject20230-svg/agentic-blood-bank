"""Request/response shapes for donor registration and the eligibility check."""
from rest_framework import serializers

from apps.core.reference import GOVERNORATES, BloodGroup

from .eligibility import CONDITIONS, RECENT_EVENTS
from .models import Donor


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
    feels_well = serializers.BooleanField()
    antibiotics_last_7_days = serializers.BooleanField()
    recent = serializers.ListField(child=serializers.ChoiceField(choices=RECENT_EVENTS), max_length=4)
    conditions = serializers.ListField(child=serializers.ChoiceField(choices=CONDITIONS), max_length=5)


class EligibilityResultSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["eligible", "temporary", "ineligible"])
    reasons = serializers.ListField(child=serializers.CharField())
    next_eligible_date = serializers.DateField(allow_null=True)
