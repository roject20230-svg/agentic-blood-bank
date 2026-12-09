"""Places endpoints (S-06, S-07; FR-41–44).

    GET   /api/places/                  public: centre + upcoming mobile visits
    GET   /api/mobile-units/verify/     public: is this van official? (?code=BB-MU-014)
    POST  /api/van-reports/             public, throttled: report an unregistered van
    GET   /api/van-reports/             staff: review queue
    PATCH /api/van-reports/<id>/        staff: mark reviewed / dismissed
    GET/POST  /api/mobile-units/            staff: registry
    PATCH     /api/mobile-units/<code>/     staff: edit / deactivate
    GET/POST  /api/visits/                  staff: schedule (?from=&to=&unit=)
    PATCH/DELETE /api/visits/<id>/          staff: change / cancel an upcoming visit
"""
from __future__ import annotations

from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.decorators import method_decorator
from django.views.decorators.gzip import gzip_page
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic, IsStaff
from apps.core.http import edge_cached

from . import selectors
from .models import MobileUnit, UnitVisit, VanReport
from .serializers import (
    MobileUnitSerializer,
    PlaceSerializer,
    UnitVisitSerializer,
    VanReportCreateSerializer,
    VanReportReceiptSerializer,
    VanReportReviewSerializer,
    VanReportSerializer,
    VerificationSerializer,
    VerifyQuerySerializer,
)
from .services import MobileUnitService, VanReportService


@method_decorator(gzip_page, name="dispatch")
class PlaceListView(APIView):
    """All public donation places for the next 30 days (bounded list: not paginated).

    Gzipped (~10x smaller: 350+ places across 27 governorates). Only this public endpoint is
    compressed: it holds no secret, so compression cannot leak one (BREACH-style attacks).
    """

    permission_classes = [IsPublic]

    @extend_schema(responses={200: PlaceSerializer(many=True)}, tags=["places"])
    def get(self, request: Request) -> Response:
        """Return the centre and scheduled visits."""
        rows = selectors.place_list(today=timezone.localdate())
        return edge_cached(Response(PlaceSerializer(rows, many=True).data), seconds=300)


class UnitVerifyView(APIView):
    """FR-41/42: say whether a van code belongs to an official, currently registered unit."""

    permission_classes = [IsPublic]

    @extend_schema(
        parameters=[OpenApiParameter("code", str, required=True, description="Van code, e.g. BB-MU-014")],
        responses={200: VerificationSerializer},
        tags=["places"],
    )
    def get(self, request: Request) -> Response:
        """Verified → unit details + next visit; otherwise `not_registered` (never a 404, so no guessing)."""
        query = VerifyQuerySerializer(data=request.query_params)
        query.is_valid(raise_exception=True)
        code: str = query.validated_data["code"]
        today = timezone.localdate()
        unit = selectors.registered_unit(code=code, today=today)
        if unit is None:
            return Response({"status": "not_registered", "code": code, "van": None})
        van = {
            "code": unit.code,
            "plate": unit.plate,
            "team_leader": {"en": unit.team_leader_en, "ar": unit.team_leader_ar},
            "valid_until": unit.registration_valid_until,
            "is_demo": unit.is_demo,
            "next_visit": selectors.next_visit(unit=unit, today=today),
        }
        return Response(VerificationSerializer({"status": "verified", "code": code, "van": van}).data)


class VanReportListCreateView(generics.ListAPIView):
    """POST: public report (FR-43, throttled). GET: staff review queue (FR-44), paginated."""

    serializer_class = VanReportSerializer
    throttle_scope = "public_forms"

    def get_permissions(self):  # type: ignore[no-untyped-def]
        """Anyone may report; only staff may read reports."""
        return [IsPublic()] if self.request.method == "POST" else [IsStaff()]

    def get_throttles(self):  # type: ignore[no-untyped-def]
        """Rate-limit only the public POST."""
        return [ScopedRateThrottle()] if self.request.method == "POST" else super().get_throttles()

    @extend_schema(request=VanReportCreateSerializer, responses={201: VanReportReceiptSerializer}, tags=["places"])
    def post(self, request: Request) -> Response:
        """Store the report and return its reference."""
        payload = VanReportCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        report = VanReportService().create(**payload.validated_data)
        return Response({"reference": report.reference}, status=status.HTTP_201_CREATED)

    @extend_schema(
        parameters=[OpenApiParameter("status", str, enum=[s.value for s in VanReport.Status])],
        responses={200: VanReportSerializer(many=True)},
        tags=["places"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        """Paginated reports, optionally filtered by ?status=new."""
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        """Reports from the selector (filter + select_related live there)."""
        return selectors.van_report_list(status=self.request.query_params.get("status"))


class VanReportReviewView(APIView):
    """FR-44: staff close a report."""

    permission_classes = [IsStaff]

    @extend_schema(request=VanReportReviewSerializer, responses={200: VanReportSerializer}, tags=["places"])
    def patch(self, request: Request, pk: int) -> Response:
        """Mark one report reviewed or dismissed, with an optional note."""
        report = get_object_or_404(VanReport, pk=pk)
        payload = VanReportReviewSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = VanReportService(actor=request.user).review(  # type: ignore[arg-type]
            report, status=payload.validated_data["status"], note=payload.validated_data["note"]
        )
        return Response(VanReportSerializer(updated).data)


class MobileUnitListCreateView(generics.ListAPIView):
    permission_classes = [IsStaff]
    serializer_class = MobileUnitSerializer
    pagination_class = None  # at most a few dozen vans

    def get_queryset(self):  # type: ignore[no-untyped-def]
        return selectors.mobile_unit_list(today=timezone.localdate())

    @extend_schema(request=MobileUnitSerializer, responses={201: MobileUnitSerializer}, tags=["places"])
    def post(self, request: Request) -> Response:
        payload = MobileUnitSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        unit = MobileUnitService(actor=request.user).save_unit(None, dict(payload.validated_data))  # type: ignore[arg-type]
        return Response(MobileUnitSerializer(unit).data, status=status.HTTP_201_CREATED)


class MobileUnitUpdateView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(request=MobileUnitSerializer, responses={200: MobileUnitSerializer}, tags=["places"])
    def patch(self, request: Request, code: str) -> Response:
        unit = get_object_or_404(MobileUnit, code=code)
        payload = MobileUnitSerializer(unit, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        data = {k: v for k, v in payload.validated_data.items() if k != "code"}
        unit = MobileUnitService(actor=request.user).save_unit(unit, data)  # type: ignore[arg-type]
        return Response(MobileUnitSerializer(unit).data)


class VisitListCreateView(generics.ListAPIView):
    permission_classes = [IsStaff]
    serializer_class = UnitVisitSerializer

    @extend_schema(
        parameters=[OpenApiParameter("from", str), OpenApiParameter("to", str), OpenApiParameter("unit", str)],
        tags=["places"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return selectors.visit_list(
            date_from=parse_date(p.get("from", "")) if p.get("from") else None,
            date_to=parse_date(p.get("to", "")) if p.get("to") else None,
            unit_code=p.get("unit") or None,
        )

    @extend_schema(request=UnitVisitSerializer, responses={201: UnitVisitSerializer}, tags=["places"])
    def post(self, request: Request) -> Response:
        payload = UnitVisitSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        visit = MobileUnitService(actor=request.user).save_visit(  # type: ignore[arg-type]
            None, dict(payload.validated_data), today=timezone.localdate()
        )
        return Response(UnitVisitSerializer(visit).data, status=status.HTTP_201_CREATED)


class VisitDetailView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(request=UnitVisitSerializer, responses={200: UnitVisitSerializer}, tags=["places"])
    def patch(self, request: Request, pk: int) -> Response:
        visit = get_object_or_404(UnitVisit.objects.select_related("unit"), pk=pk)
        payload = UnitVisitSerializer(visit, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        visit = MobileUnitService(actor=request.user).save_visit(  # type: ignore[arg-type]
            visit, dict(payload.validated_data), today=timezone.localdate()
        )
        return Response(UnitVisitSerializer(visit).data)

    @extend_schema(responses={204: None}, tags=["places"])
    def delete(self, request: Request, pk: int) -> Response:
        visit = get_object_or_404(UnitVisit.objects.select_related("unit"), pk=pk)
        MobileUnitService(actor=request.user).delete_visit(visit, today=timezone.localdate())  # type: ignore[arg-type]
        return Response(status=status.HTTP_204_NO_CONTENT)
