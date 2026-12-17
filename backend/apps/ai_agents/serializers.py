"""Shapes of the agent endpoints (FR-60 decision log, assistant)."""

from __future__ import annotations

from rest_framework import serializers

from .models import AgentDecision, AgentRun


class AgentDecisionSerializer(serializers.ModelSerializer):
    reason = serializers.SerializerMethodField()
    campaign_id = serializers.IntegerField(allow_null=True, read_only=True)
    campaign_status = serializers.CharField(source="campaign.status", default=None, read_only=True)
    campaign_auto_sent = serializers.BooleanField(source="campaign.auto_sent", default=False, read_only=True)

    class Meta:
        model = AgentDecision
        fields = [
            "id", "agent", "action", "level", "blood_group", "reason", "data", "campaign_id", "campaign_status",
            "campaign_auto_sent",
        ]  # fmt: skip

    def get_reason(self, obj: AgentDecision) -> dict[str, str]:
        return {"en": obj.reason_en, "ar": obj.reason_ar}


class AgentRunSerializer(serializers.ModelSerializer):
    report = serializers.SerializerMethodField()
    decisions = AgentDecisionSerializer(many=True, read_only=True)

    class Meta:
        model = AgentRun
        fields = [
            "id", "run_date", "created_at", "source", "trigger", "llm_provider", "llm_model", "report", "facts",
            "decisions",
        ]  # fmt: skip

    def get_report(self, obj: AgentRun) -> dict[str, str]:
        return {"en": obj.report_en, "ar": obj.report_ar}


class AgentRunUploadSerializer(serializers.Serializer):
    """What ai/agents/run.py posts. The service validates each decision again before acting."""

    llm = serializers.DictField(required=False)
    report = serializers.DictField(child=serializers.CharField(allow_blank=True, max_length=2000))
    facts = serializers.DictField(required=False)
    decisions = serializers.ListField(child=serializers.DictField(), max_length=40)


class AssistantQuestionSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=400, trim_whitespace=True)
    lang = serializers.ChoiceField(choices=["en", "ar"], default="en")


class AssistantFeedbackSerializer(serializers.Serializer):
    """Anonymous vote on one answer: nothing that could identify the visitor or the question."""

    helpful = serializers.BooleanField()
    lang = serializers.ChoiceField(choices=["en", "ar"])
    provider = serializers.CharField(max_length=20, allow_blank=True, default="")
    refused = serializers.BooleanField(default=False)


class AssistantAnswerSerializer(serializers.Serializer):
    answer = serializers.CharField()
    sources = serializers.ListField(child=serializers.CharField())
    links = serializers.ListField(child=serializers.DictField())
    provider = serializers.CharField()
    #: True when the question asked for cases, records or personal data (FR-02): nothing was looked up.
    refused = serializers.BooleanField()
