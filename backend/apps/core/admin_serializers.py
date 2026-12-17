"""Shapes of the admin screens (S-50…S-56)."""

from __future__ import annotations

from rest_framework import serializers

from apps.accounts.models import User
from apps.ai_agents.models import DemandForecast
from apps.core.models import AuditLog
from apps.core.reference import GOVERNORATES, BloodGroup
from apps.donors.models import Donor
from apps.notifications.models import OutboundMessage
from apps.places.models import Centre, MobileUnit

from .admin_portal import ASSIGNABLE_ROLES


class AdminStockRowSerializer(serializers.Serializer):
    blood_group = serializers.CharField()
    available = serializers.IntegerField()
    status = serializers.CharField()


class ExpiringUnitSerializer(serializers.Serializer):
    unit_number = serializers.CharField()
    blood_group = serializers.CharField()
    component = serializers.CharField()
    expires_on = serializers.DateField()


class MonthRowSerializer(serializers.Serializer):
    month = serializers.CharField()
    donations = serializers.IntegerField()
    used = serializers.IntegerField()
    discarded = serializers.IntegerField()
    expired = serializers.IntegerField()


class AdminKpiSerializer(serializers.Serializer):
    stock = AdminStockRowSerializer(many=True)
    expiring_count = serializers.IntegerField()
    expiring = ExpiringUnitSerializer(many=True)
    requests_closed_30d = serializers.IntegerField()
    requests_issued_30d = serializers.IntegerField()
    fulfilment_rate = serializers.FloatField(allow_null=True)
    avg_response_hours = serializers.FloatField(allow_null=True)
    active_donors = serializers.IntegerField()
    total_donors = serializers.IntegerField()
    pending_donors = serializers.IntegerField()
    trend = MonthRowSerializer(many=True)


class ForecastRowSerializer(serializers.ModelSerializer):
    recent_30_days = serializers.SerializerMethodField()

    class Meta:
        model = DemandForecast
        fields = ["blood_group", "next_7_days", "next_30_days", "model", "mae", "recent_30_days"]

    def get_recent_30_days(self, obj: DemandForecast) -> int:
        return self.context.get("recent", {}).get(obj.blood_group, 0)


class ForecastsSerializer(serializers.Serializer):
    run_date = serializers.DateField(allow_null=True)
    model = serializers.CharField(allow_null=True)
    mean_mae = serializers.FloatField(allow_null=True)
    rows = ForecastRowSerializer(many=True)


class ForecastUploadRowSerializer(serializers.Serializer):
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices)
    next_7_days = serializers.FloatField(min_value=0)
    next_30_days = serializers.FloatField(min_value=0)
    model = serializers.ChoiceField(choices=DemandForecast.Model.choices)
    mae = serializers.FloatField(min_value=0, allow_null=True)


class ForecastUploadSerializer(serializers.Serializer):
    forecasts = ForecastUploadRowSerializer(many=True, allow_empty=False)


class AdminUserSerializer(serializers.ModelSerializer):
    hospital = serializers.SerializerMethodField()
    last_login = serializers.DateTimeField(allow_null=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "first_name", "last_name", "email", "role", "is_active",
            "preferred_language", "hospital", "last_login", "date_joined", "mfa_enabled", "is_demo_account",
            "locked_until",
        ]  # fmt: skip

    def get_hospital(self, obj: User) -> dict[str, str] | None:
        profile = getattr(obj, "hospital_profile", None)
        if profile is None:
            return None
        return {"slug": profile.hospital.slug, "en": profile.hospital.name_en, "ar": profile.hospital.name_ar}


class NewUserSerializer(serializers.Serializer):
    username = serializers.RegexField(r"^[A-Za-z0-9_.-]{3,30}$")
    first_name = serializers.CharField(max_length=60)
    last_name = serializers.CharField(max_length=60, allow_blank=True, default="")
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=list(ASSIGNABLE_ROLES))
    preferred_language = serializers.ChoiceField(choices=User.Language.choices, default=User.Language.ARABIC)
    hospital = serializers.CharField(max_length=60, allow_blank=True, default="")


class UserChangesSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=list(ASSIGNABLE_ROLES), required=False)
    is_active = serializers.BooleanField(required=False)
    hospital = serializers.CharField(max_length=60, required=False, allow_blank=True)
    reset_mfa = serializers.BooleanField(required=False, default=False)
    unlock = serializers.BooleanField(required=False, default=False)


class PendingDonorSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    masked_national_id = serializers.CharField()

    class Meta:
        model = Donor
        fields = ["donor_code", "full_name", "masked_national_id", "governorate", "blood_group", "created_at"]

    def get_full_name(self, obj: Donor) -> str:
        return obj.user.get_full_name() or obj.user.username


class CentreSerializer(serializers.ModelSerializer):
    governorate = serializers.ChoiceField(choices=GOVERNORATES)

    class Meta:
        model = Centre
        fields = ["name_en", "name_ar", "address_en", "address_ar", "governorate", "opens", "closes"]


class ThresholdSerializer(serializers.Serializer):
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices)
    critical_below = serializers.IntegerField(min_value=0, max_value=1000)
    low_below = serializers.IntegerField(min_value=1, max_value=1000)


class SettingsSerializer(serializers.Serializer):
    centre = CentreSerializer(allow_null=True, required=False)
    alert_radius_km = serializers.IntegerField(min_value=1, max_value=200, required=False)
    contact_phone = serializers.RegexField(r"^[0-9+ ]{0,20}$", allow_blank=True, required=False)
    contact_email = serializers.EmailField(allow_blank=True, required=False)
    #: FR-59: days between donations (56–365, the shortest any guideline allows is 8 weeks).
    interval_days_male = serializers.IntegerField(min_value=56, max_value=365, required=False)
    interval_days_female = serializers.IntegerField(min_value=56, max_value=365, required=False)
    reminders_enabled = serializers.BooleanField(required=False)
    #: AI agent autonomy (critical shortages only) and its hard cap per alert.
    agent_auto_send = serializers.BooleanField(required=False)
    agent_auto_max_donors = serializers.IntegerField(min_value=1, max_value=100, required=False)
    agent_auto_min_level = serializers.ChoiceField(choices=["medium", "high", "critical"], required=False)
    thresholds = ThresholdSerializer(many=True, required=False)


class VanSerializer(serializers.ModelSerializer):
    class Meta:
        model = MobileUnit
        fields = [
            "code",
            "plate",
            "team_leader_en",
            "team_leader_ar",
            "registration_valid_until",
            "is_active",
            "is_demo",
        ]
        extra_kwargs = {"code": {"validators": []}}
        read_only_fields = ["is_demo"]


class AuditRowSerializer(serializers.ModelSerializer):
    actor = serializers.CharField(source="actor.username", allow_null=True, default=None)

    class Meta:
        model = AuditLog
        fields = ["id", "created_at", "actor", "action", "target", "details"]


class MessageRowSerializer(serializers.ModelSerializer):
    donor_code = serializers.CharField(source="donor.donor_code")
    campaign_group = serializers.CharField(source="campaign.blood_group", allow_null=True, default=None)

    class Meta:
        model = OutboundMessage
        fields = ["id", "created_at", "channel", "status", "donor_code", "campaign_group", "body", "error", "sent_at"]
