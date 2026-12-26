"""Hospital requester endpoints (S-20…S-23; FR-26, FR-45, FR-46). Own hospital only.

GET  /api/dashboard/hospital/                              KPI summary
GET  /api/hospital/requests/?status=&search=               S-20 my requests
POST /api/hospital/requests/                               S-21 new request
GET  /api/hospital/requests/<code>/                        S-22 detail + timeline
PUT  /api/hospital/requests/<code>/                        S-22 edit while pending
POST /api/hospital/requests/<code>/cancel/                 S-22 cancel while pending
GET  /api/hospital/urgent-requests/?pending=1              S-23 urgent requests naming us
POST /api/hospital/urgent-requests/<code>/confirm/         S-23 confirm (FR-46)
POST /api/hospital/urgent-requests/<code>/reject/          S-23 reject with a reason
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsHospitalRequester

from . import hospital
from .serializers import (
    HospitalRequestCreateSerializer,
    HospitalSummarySerializer,
    HospitalUrgentSerializer,
    OwnRequestDetailSerializer,
    OwnRequestSerializer,
    ReasonSerializer,
)


class HospitalSummaryView(APIView):
    """KPI cards above "My requests"."""

    permission_classes = [IsHospitalRequester]

    @extend_schema(responses={200: HospitalSummarySerializer}, tags=["hospital"])
    def get(self, request: Request) -> Response:
        return Response(hospital.hospital_summary(request.user))  # type: ignore[arg-type]


class OwnRequestListCreateView(generics.ListAPIView):
    """S-20 list (filter + search) and S-21 create."""

    permission_classes = [IsHospitalRequester]
    serializer_class = OwnRequestSerializer
    ordering_fields = ["needed_by", "created_at", "units"]

    @extend_schema(parameters=[OpenApiParameter("status", str), OpenApiParameter("search", str)], tags=["hospital"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return hospital.own_requests(
            self.request.user,  # type: ignore[arg-type]
            status=p.get("status") or None,
            search=p.get("search") or None,
        ).order_by("-created_at")

    @extend_schema(
        request=HospitalRequestCreateSerializer, responses={201: OwnRequestDetailSerializer}, tags=["hospital"]
    )
    def post(self, request: Request) -> Response:
        payload = HospitalRequestCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        created = hospital.HospitalPortalService(actor=request.user).create_request(  # type: ignore[arg-type]
            hospital.NewHospitalRequest(**payload.validated_data)
        )
        body = OwnRequestDetailSerializer(hospital.own_request(request.user, created.code)).data  # type: ignore[arg-type]
        return Response(body, status=status.HTTP_201_CREATED)


class OwnRequestDetailView(APIView):
    """S-22: one of our requests (another hospital's code answers 404)."""

    permission_classes = [IsHospitalRequester]

    @extend_schema(responses={200: OwnRequestDetailSerializer}, tags=["hospital"])
    def get(self, request: Request, code: str) -> Response:
        return Response(OwnRequestDetailSerializer(hospital.own_request(request.user, code)).data)  # type: ignore[arg-type]

    @extend_schema(
        request=HospitalRequestCreateSerializer, responses={200: OwnRequestDetailSerializer}, tags=["hospital"]
    )
    def put(self, request: Request, code: str) -> Response:
        target = hospital.own_request(request.user, code)  # type: ignore[arg-type]
        payload = HospitalRequestCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        hospital.edit_request(request.user, target, hospital.NewHospitalRequest(**payload.validated_data))  # type: ignore[arg-type]
        return Response(OwnRequestDetailSerializer(hospital.own_request(request.user, code)).data)  # type: ignore[arg-type]


class OwnRequestCancelView(APIView):
    """S-22: cancel while the request is still waiting."""

    permission_classes = [IsHospitalRequester]

    @extend_schema(request=None, responses={200: OwnRequestDetailSerializer}, tags=["hospital"])
    def post(self, request: Request, code: str) -> Response:
        target = hospital.own_request(request.user, code)  # type: ignore[arg-type]
        hospital.HospitalPortalService(actor=request.user).cancel(target)  # type: ignore[arg-type]
        return Response(OwnRequestDetailSerializer(hospital.own_request(request.user, code)).data)  # type: ignore[arg-type]


class HospitalUrgentListView(generics.ListAPIView):
    """S-23: public urgent requests that name this hospital (?pending=1: still to confirm)."""

    permission_classes = [IsHospitalRequester]
    serializer_class = HospitalUrgentSerializer

    @extend_schema(parameters=[OpenApiParameter("pending", str)], tags=["hospital"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        pending = self.request.query_params.get("pending") == "1"
        return hospital.urgent_for_hospital(self.request.user, pending_only=pending)  # type: ignore[arg-type]


class HospitalUrgentConfirmView(APIView):
    """S-23 / FR-46: "yes, we sent this". Only confirmed requests may alert donors."""

    permission_classes = [IsHospitalRequester]

    @extend_schema(request=None, responses={200: HospitalUrgentSerializer}, tags=["hospital"])
    def post(self, request: Request, code: str) -> Response:
        target = hospital.own_urgent(request.user, code)  # type: ignore[arg-type]
        updated = hospital.HospitalPortalService(actor=request.user).confirm_urgent(target)  # type: ignore[arg-type]
        return Response(HospitalUrgentSerializer(updated).data)


class HospitalUrgentRejectView(APIView):
    """S-23: "we did not send this" (a reason is required)."""

    permission_classes = [IsHospitalRequester]

    @extend_schema(request=ReasonSerializer, responses={200: HospitalUrgentSerializer}, tags=["hospital"])
    def post(self, request: Request, code: str) -> Response:
        payload = ReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = hospital.own_urgent(request.user, code)  # type: ignore[arg-type]
        updated = hospital.HospitalPortalService(actor=request.user).reject_urgent(  # type: ignore[arg-type]
            target, reason=payload.validated_data["reason"]
        )
        return Response(HospitalUrgentSerializer(updated).data)
