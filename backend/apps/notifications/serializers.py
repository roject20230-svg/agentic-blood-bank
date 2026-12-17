"""Shapes for notifications and outreach (no donor personal data beyond code/first name/group)."""
from rest_framework import serializers

from .models import Notification, OutreachCampaign


class NotificationSerializer(serializers.ModelSerializer):
    title = serializers.SerializerMethodField()
    body = serializers.SerializerMethodField()
    read = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "body", "link", "read", "created_at"]

    def get_title(self, obj: Notification) -> dict[str, str]:
        return {"en": obj.title_en, "ar": obj.title_ar}

    def get_body(self, obj: Notification) -> dict[str, str]:
        return {"en": obj.body_en, "ar": obj.body_ar}

    def get_read(self, obj: Notification) -> bool:
        return obj.read_at is not None


class MarkReadSerializer(serializers.Serializer):
    """`{"ids": [1, 2]}` or `{}` for all."""

    ids = serializers.ListField(child=serializers.IntegerField(), required=False)


class RecipientSerializer(serializers.Serializer):
    donor_code = serializers.CharField()
    first_name = serializers.CharField(source="user.first_name")
    blood_group = serializers.CharField()
    governorate = serializers.CharField()
    channel = serializers.CharField()


class CampaignSerializer(serializers.ModelSerializer):
    reason = serializers.SerializerMethodField()
    message = serializers.SerializerMethodField()
    recipient_count = serializers.IntegerField(read_only=True)
    decided_by = serializers.StringRelatedField()
    urgent_code = serializers.CharField(source="urgent_request.code", default=None)

    class Meta:
        model = OutreachCampaign
        fields = [
            "id",
            "kind",
            "status",
            "blood_group",
            "reason",
            "message",
            "proposed_by",
            "auto_sent",
            "recipient_count",
            "urgent_code",
            "decided_by",
            "decided_at",
            "reject_reason",
            "created_at",
        ]

    def get_reason(self, obj: OutreachCampaign) -> dict[str, str]:
        return {"en": obj.reason_en, "ar": obj.reason_ar}

    def get_message(self, obj: OutreachCampaign) -> dict[str, str]:
        return {"en": obj.message_en, "ar": obj.message_ar}


class CampaignDetailSerializer(CampaignSerializer):
    recipients = serializers.SerializerMethodField()

    class Meta(CampaignSerializer.Meta):
        fields = [*CampaignSerializer.Meta.fields, "recipients"]

    def get_recipients(self, obj: OutreachCampaign) -> list[dict[str, str]]:
        donors = [r.donor for r in obj.recipients.select_related("donor__user")[:200]]
        return RecipientSerializer(donors, many=True).data  # type: ignore[return-value]


class ReasonSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=300)


class ProposeSerializer(serializers.Serializer):
    blood_group = serializers.ChoiceField(choices=["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
