"""Urgent request endpoints (S-08/S-09; FR-45–48).

    GET  /api/hospitals/                             public
    POST /api/urgent-requests/                       public, throttled
    GET  /api/urgent-requests/<code>/status/         public live status
    POST /api/urgent-requests/<code>/advance/        staff: next stage (FR-46 verification first)
    POST /api/urgent-requests/<code>/reject/         staff
"""
from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic, IsStaff

from . import selectors
from .serializers import (
    AdvanceSerializer,
    HospitalSerializer,
    RejectSerializer,
    UrgentRequestCreatedSerializer,
    UrgentRequestCreateSerializer,
    UrgentRequestStatusSerializer,
)
from .services import NewUrgentRequest, UrgentRequestService


class HospitalListView(APIView):
    """Hospitals that may send urgent requests (small list, not paginated)."""

    permission_classes = [IsPublic]

    @extend_schema(responses={200: HospitalSerializer(many=True)}, tags=["requests"])
    def get(self, request: Request) -> Response:
        return Response(HospitalSerializer(selectors.hospital_list(), many=True).data)


class UrgentRequestCreateView(APIView):
    """FR-45: hospital staff submit a request; it waits for staff verification (FR-46)."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_forms"

    @extend_schema(
        request=UrgentRequestCreateSerializer, responses={201: UrgentRequestCreatedSerializer}, tags=["requests"]
    )
    def post(self, request: Request) -> Response:
        payload = UrgentRequestCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        data["hospital"] = data.pop("hospital_id")
        created = UrgentRequestService().create(NewUrgentRequest(**data))
        return Response({"code": created.code}, status=status.HTTP_201_CREATED)


class UrgentRequestStatusView(APIView):
    """FR-47/48: live status by tracking code."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []

    @extend_schema(responses={200: UrgentRequestStatusSerializer}, tags=["requests"])
    def get(self, request: Request, code: str) -> Response:
        return Response(UrgentRequestStatusSerializer(selectors.urgent_request_by_code(code=code)).data)


class UrgentRequestAdvanceView(APIView):
    """Staff move a request to its next stage."""

    permission_classes = [IsStaff]

    @extend_schema(request=AdvanceSerializer, responses={200: UrgentRequestStatusSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        payload = AdvanceSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = selectors.urgent_request_by_code(code=code)
        updated = UrgentRequestService(actor=request.user).advance(  # type: ignore[arg-type]
            target, units_ready=payload.validated_data.get("units_ready")
        )
        return Response(UrgentRequestStatusSerializer(selectors.urgent_request_by_code(code=updated.code)).data)


class UrgentRequestRejectView(APIView):
    """Staff stop a request the hospital could not confirm."""

    permission_classes = [IsStaff]

    @extend_schema(request=RejectSerializer, responses={200: UrgentRequestStatusSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        payload = RejectSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = selectors.urgent_request_by_code(code=code)
        UrgentRequestService(actor=request.user).reject(target, note=payload.validated_data["note"])  # type: ignore[arg-type]
        return Response(UrgentRequestStatusSerializer(selectors.urgent_request_by_code(code=code)).data)
