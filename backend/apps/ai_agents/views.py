"""Agent endpoints.

* GET  /api/jobs/agent-context/  (X-Jobs-Token) the numbers the daily agents look at.
* POST /api/jobs/agent-run/      (X-Jobs-Token) the agents' decisions; drafts only (FR-34, FR-60).
* GET  /api/agents/runs/         (staff, admin)  the decision log and daily briefing (S-57).
* POST /api/assistant/           (public)        the website chatbot (FR-61).
* POST /api/assistant/feedback/  (public)        anonymous "was this helpful?" vote.
"""

from __future__ import annotations

from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import extend_schema
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import HasJobsToken, IsPublic, IsStaff

from .agents import AgentRunService, build_context, latest_runs
from .assistant import answer
from .models import AssistantFeedback
from .serializers import (
    AgentRunSerializer,
    AgentRunUploadSerializer,
    AssistantAnswerSerializer,
    AssistantFeedbackSerializer,
    AssistantQuestionSerializer,
)


class AgentContextView(APIView):
    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["platform"])
    def get(self, request: Request) -> Response:
        from django.utils import timezone

        return Response(build_context(timezone.localdate()))


class AgentRunUploadView(APIView):
    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=AgentRunUploadSerializer, responses={201: AgentRunSerializer}, tags=["platform"])
    def post(self, request: Request) -> Response:
        form = AgentRunUploadSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        run = AgentRunService().record(form.validated_data)
        return Response(AgentRunSerializer(run).data, status=201)


class AgentRunListView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(responses={200: AgentRunSerializer(many=True)}, tags=["agents"])
    def get(self, request: Request) -> Response:
        return Response(AgentRunSerializer(latest_runs(), many=True).data)


class AssistantView(APIView):
    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "assistant"

    @extend_schema(request=AssistantQuestionSerializer, responses={200: AssistantAnswerSerializer}, tags=["agents"])
    def post(self, request: Request) -> Response:
        form = AssistantQuestionSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        return Response(answer(form.validated_data["question"], form.validated_data["lang"]))


class AssistantFeedbackView(APIView):
    """Anonymous 👍/👎 on an answer (rate-limited like the assistant itself)."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "assistant"

    @extend_schema(request=AssistantFeedbackSerializer, responses={201: None}, tags=["agents"])
    def post(self, request: Request) -> Response:
        form = AssistantFeedbackSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        AssistantFeedback.objects.create(**form.validated_data)
        return Response(status=201)
