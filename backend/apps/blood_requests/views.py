"""Urgent request endpoints (S-08/S-09; FR-45–48).

GET  /api/hospitals/                             public
POST /api/urgent-requests/                       public, throttled
GET  /api/urgent-requests/<code>/status/         public live status
POST /api/urgent-requests/<code>/advance/        staff: next stage (FR-46 verification first)
POST /api/urgent-requests/<code>/reject/         staff
GET  /api/urgent-requests/review/                staff list (?stage=&open=1)
POST /api/urgent-requests/<code>/verify/         staff: confirmed with hospital (FR-46)
GET  /api/hospital-requests/                     staff queue (?status=open&search=)
GET  /api/hospital-requests/<code>/              staff: detail + reserved units + suggestions
PUT  /api/hospital-requests/<code>/              staff: correct a waiting request (the hospital is told)
POST /api/hospital-requests/<code>/reserve/      staff: {"unit_ids": [...]}
POST /api/hospital-requests/<code>/release/      staff: {"unit_ids": [...]} or {} for all
POST /api/hospital-requests/<code>/issue/        staff
POST /api/hospital-requests/<code>/reject/       staff: {"reason": "..."}
"""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic, IsStaff
from apps.inventory.selectors import suggested_units
from apps.inventory.serializers import BloodUnitSerializer

from . import selectors
from .hospital import NewHospitalRequest, edit_request
from .processing import RequestProcessingService
from .serializers import (
    AdvanceSerializer,
    HospitalRequestCreateSerializer,
    HospitalRequestDetailSerializer,
    HospitalRequestProcessingSerializer,
    HospitalRequestSerializer,
    HospitalSerializer,
    OptionalUnitIdsSerializer,
    RejectSerializer,
    UnitIdsSerializer,
    UrgentRequestCreatedSerializer,
    UrgentRequestCreateSerializer,
    UrgentRequestStaffSerializer,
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


class UrgentRequestStaffListView(generics.ListAPIView):
    """S-36 review list (staff). POST to /urgent-requests/ stays public (create view)."""

    permission_classes = [IsStaff]
    serializer_class = UrgentRequestStaffSerializer

    @extend_schema(parameters=[OpenApiParameter("stage", str), OpenApiParameter("open", str)], tags=["requests"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return selectors.urgent_request_list(stage=p.get("stage") or None, open_only=p.get("open") == "1")


class UrgentRequestVerifyView(APIView):
    """FR-46: staff confirmed the request with the hospital by phone."""

    permission_classes = [IsStaff]

    @extend_schema(request=None, responses={200: UrgentRequestStaffSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        target = selectors.urgent_request_by_code(code=code)
        UrgentRequestService(actor=request.user).verify(target)  # type: ignore[arg-type]
        return Response(UrgentRequestStaffSerializer(selectors.urgent_request_by_code(code=code)).data)


class HospitalRequestQueueView(generics.ListAPIView):
    """S-35 requests queue: soonest deadline first."""

    permission_classes = [IsStaff]
    serializer_class = HospitalRequestSerializer
    ordering_fields = ["needed_by", "created_at", "units"]

    @extend_schema(parameters=[OpenApiParameter("status", str), OpenApiParameter("search", str)], tags=["requests"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return selectors.hospital_request_list(status=p.get("status") or None, search=p.get("search") or None)


def _detail_body(code: str) -> dict[str, object]:
    """Request detail + FEFO suggestions for the units still missing (used after every action)."""
    target = selectors.hospital_request_by_code(code=code)
    body = dict(HospitalRequestDetailSerializer(target).data)
    missing = target.units - target.reserved_units.count()
    suggestions = (
        suggested_units(
            blood_group=target.blood_group,
            component=target.component,  # type: ignore[arg-type]
            count=missing,
            today=timezone.localdate(),
        )
        if missing > 0 and target.status in target.OPEN
        else []
    )
    body["suggested_units"] = BloodUnitSerializer(suggestions, many=True).data
    return body


class HospitalRequestDetailView(APIView):
    """One request with its reserved units and FEFO suggestions for the remaining ones."""

    permission_classes = [IsStaff]

    @extend_schema(responses={200: HospitalRequestProcessingSerializer}, tags=["requests"])
    def get(self, request: Request, code: str) -> Response:
        return Response(_detail_body(code))

    @extend_schema(
        request=HospitalRequestCreateSerializer,
        responses={200: HospitalRequestProcessingSerializer},
        tags=["requests"],
    )
    def put(self, request: Request, code: str) -> Response:
        target = selectors.hospital_request_by_code(code=code)
        payload = HospitalRequestCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        edit_request(request.user, target, NewHospitalRequest(**payload.validated_data))  # type: ignore[arg-type]
        return Response(_detail_body(code))


class _RequestActionView(APIView):
    """Shared plumbing for actions: staff only; respond with the fresh detail."""

    permission_classes = [IsStaff]

    @staticmethod
    def respond(code: str) -> Response:
        return Response(_detail_body(code))


class HospitalRequestReserveView(_RequestActionView):
    @extend_schema(request=UnitIdsSerializer, responses={200: HospitalRequestProcessingSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        payload = UnitIdsSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = selectors.hospital_request_by_code(code=code)
        RequestProcessingService(actor=request.user).reserve(target, unit_ids=payload.validated_data["unit_ids"])  # type: ignore[arg-type]
        return self.respond(code)


class HospitalRequestReleaseView(_RequestActionView):
    @extend_schema(
        request=OptionalUnitIdsSerializer, responses={200: HospitalRequestProcessingSerializer}, tags=["requests"]
    )
    def post(self, request: Request, code: str) -> Response:
        payload = OptionalUnitIdsSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = selectors.hospital_request_by_code(code=code)
        RequestProcessingService(actor=request.user).release(target, unit_ids=payload.validated_data.get("unit_ids"))  # type: ignore[arg-type]
        return self.respond(code)


class HospitalRequestIssueView(_RequestActionView):
    @extend_schema(request=None, responses={200: HospitalRequestProcessingSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        target = selectors.hospital_request_by_code(code=code)
        RequestProcessingService(actor=request.user).issue(target)  # type: ignore[arg-type]
        return self.respond(code)


class HospitalRequestRejectView(_RequestActionView):
    @extend_schema(request=RejectSerializer, responses={200: HospitalRequestProcessingSerializer}, tags=["requests"])
    def post(self, request: Request, code: str) -> Response:
        payload = RejectSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        target = selectors.hospital_request_by_code(code=code)
        RequestProcessingService(actor=request.user).reject(target, reason=payload.validated_data["note"])  # type: ignore[arg-type]
        return self.respond(code)
