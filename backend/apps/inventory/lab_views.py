"""Lab endpoints (S-40, S-41; FR-24). Lab technicians and admins only.

GET  /api/dashboard/lab/                         S-40 KPI cards
GET  /api/lab/queue/                             S-40 units waiting for tests (filters, ?ordering=)
GET  /api/lab/results/                           recent results (?decision=pass|discard)
GET  /api/lab/units/<unit_number>/               S-41 unit header (and its result once recorded)
POST /api/lab/units/<unit_number>/screening/     S-41 record results -> release or discard, audited
"""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsLab

from . import lab
from .lab_serializers import (
    LabSummarySerializer,
    LabUnitSerializer,
    QueueUnitSerializer,
    ScreeningInputSerializer,
    ScreeningResultSerializer,
)


def _needs() -> dict[str, str]:
    return {row["blood_group"]: row["status"] for row in lab.blood_needs()}


class LabSummaryView(APIView):
    permission_classes = [IsLab]

    @extend_schema(responses={200: LabSummarySerializer}, tags=["lab"])
    def get(self, request: Request) -> Response:
        return Response(LabSummarySerializer(lab.lab_summary(timezone.localdate())).data)


class ScreeningQueueView(generics.ListAPIView):
    """Default order: groups short in stock first, then the longest waiting."""

    permission_classes = [IsLab]
    serializer_class = QueueUnitSerializer
    ordering_fields = ["collected_on", "expires_on", "unit_number"]

    @extend_schema(
        parameters=[
            OpenApiParameter("blood_group", str),
            OpenApiParameter("component", str),
            OpenApiParameter("search", str),
        ],
        tags=["lab"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return lab.screening_queue(
            blood_group=p.get("blood_group") or None,
            component=p.get("component") or None,
            search=p.get("search") or None,
        )

    def get_serializer_context(self) -> dict[str, object]:
        return {**super().get_serializer_context(), "needs": _needs()}


class ScreeningResultListView(generics.ListAPIView):
    permission_classes = [IsLab]
    serializer_class = ScreeningResultSerializer
    ordering_fields = ["created_at"]

    @extend_schema(parameters=[OpenApiParameter("decision", str)], tags=["lab"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        return lab.recent_results(decision=self.request.query_params.get("decision") or None)


class LabUnitView(APIView):
    permission_classes = [IsLab]

    @extend_schema(responses={200: LabUnitSerializer}, tags=["lab"])
    def get(self, request: Request, unit_number: str) -> Response:
        unit = lab.lab_unit(unit_number)
        return Response(LabUnitSerializer(unit, context={"needs": _needs()}).data)


class RecordScreeningView(APIView):
    permission_classes = [IsLab]

    @extend_schema(request=ScreeningInputSerializer, responses={201: LabUnitSerializer}, tags=["lab"])
    def post(self, request: Request, unit_number: str) -> Response:
        unit = lab.lab_unit(unit_number)
        form = ScreeningInputSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        lab.LabService(actor=request.user).record(unit, lab.ScreeningInput(**form.validated_data))  # type: ignore[arg-type]
        return Response(LabUnitSerializer(lab.lab_unit(unit_number), context={"needs": _needs()}).data, status=201)
