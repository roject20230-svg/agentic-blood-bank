"""Agent endpoints.

* GET  /api/jobs/agent-context/  (X-Jobs-Token) the numbers the daily agents look at.
* POST /api/jobs/agent-run/      (X-Jobs-Token) the agents' decisions; drafts only (FR-34, FR-60).
* GET  /api/agents/runs/         (staff, admin)  the decision log and daily briefing (S-57).
* POST /api/agents/run/          (staff, admin)  "Run now": the agents run at once (live).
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

from apps.accounts.permissions import HasJobsToken, IsPublic, IsStaff, IsTeam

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


class AgentRunNowView(APIView):
    """S-57 "Run now": the agents look at the stock right now and act (autonomy rules apply)."""

    permission_classes = [IsStaff]

    @extend_schema(request=None, responses={201: AgentRunSerializer}, tags=["agents"])
    def post(self, request: Request) -> Response:
        from datetime import timedelta

        from django.utils import timezone

        from apps.core.exceptions import Conflict

        from .live import run_agents_now
        from .models import AgentRun

        recent = timezone.now() - timedelta(seconds=30)
        if AgentRun.objects.filter(source=AgentRun.Source.MANUAL, created_at__gte=recent).exists():
            raise Conflict("The agents just ran. Wait a few seconds.", code="agents_just_ran")
        run = run_agents_now(trigger="manual", source=AgentRun.Source.MANUAL, actor=request.user, use_llm=True)
        return Response(AgentRunSerializer(run).data, status=201)


class ScheduledAgentsView(APIView):
    """Every hour (GitHub Actions cron): the agents look at the stock and act, all day long."""

    permission_classes = [HasJobsToken]

    @extend_schema(request=None, responses={201: dict}, tags=["jobs"])
    def post(self, request: Request) -> Response:
        from .demo_show import end_if_overdue
        from .live import run_agents_now
        from .models import AgentRun

        end_if_overdue()  # a forgotten live demo must not keep the stock low
        run = run_agents_now(trigger="hourly", source=AgentRun.Source.SCHEDULE)
        acted = run.decisions.filter(action="auto_sent").count()
        return Response({"run": run.pk, "decisions": run.decisions.count(), "auto_sent": acted}, status=201)


class WakeAgentsView(APIView):
    """A team member opened the dashboard: if the agents have been idle 15+ minutes, they run now,
    so the team always finds them up to date (and already acting)."""

    permission_classes = [IsTeam]

    @extend_schema(request=None, responses={200: dict}, tags=["agents"])
    def post(self, request: Request) -> Response:
        from .live import wake_if_idle

        run = wake_if_idle()
        return Response({"ran": run is not None, "run": run.pk if run else None})


class AutonomyView(APIView):
    """S-57: is the agent allowed to send critical alerts itself? (Changed by the admin in Settings.)"""

    permission_classes = [IsStaff]

    @extend_schema(responses={200: dict}, tags=["agents"])
    def get(self, request: Request) -> Response:
        from apps.core.models import CentreSettings

        row = CentreSettings.load()
        return Response(
            {
                "agent_auto_send": row.agent_auto_send,
                "agent_auto_max_donors": row.agent_auto_max_donors,
                "agent_auto_min_level": row.agent_auto_min_level,
            }
        )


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
