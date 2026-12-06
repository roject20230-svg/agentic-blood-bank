"""Stock and unit endpoints.

    GET  /api/stock/needs/             public: groups needed now
    GET  /api/stock/summary/           staff: available units per group/component
    GET  /api/units/                   staff: units table (filters, FEFO order)
    POST /api/units/<id>/discard/      staff: discard with reason
"""
from __future__ import annotations

from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic, IsStaff
from apps.core.http import edge_cached

from . import selectors
from .models import BloodUnit
from .serializers import BloodNeedSerializer, BloodUnitSerializer, DiscardSerializer, StockRowSerializer
from .services import InventoryService


class BloodNeedsView(APIView):
    """Groups running low, for the home page's "Blood needed now" card."""

    permission_classes = [IsPublic]

    @extend_schema(responses={200: BloodNeedSerializer(many=True)}, tags=["stock"])
    def get(self, request: Request) -> Response:
        # Short edge cache: needs change during the day; a minute of delay is fine for a public banner.
        return edge_cached(Response(BloodNeedSerializer(selectors.blood_needs(), many=True).data), seconds=60)


class StockSummaryView(APIView):
    """Available units per blood group (S-34 chart and cards)."""

    permission_classes = [IsStaff]

    @extend_schema(responses={200: StockRowSerializer(many=True)}, tags=["stock"])
    def get(self, request: Request) -> Response:
        return Response(StockRowSerializer(selectors.stock_summary(), many=True).data)


class UnitListView(generics.ListAPIView):
    """Units table with filters: ?status=&blood_group=&component=&expiring_within=3&search=."""

    permission_classes = [IsStaff]
    serializer_class = BloodUnitSerializer
    ordering_fields = ["expires_on", "collected_on", "unit_number", "blood_group"]

    @extend_schema(
        parameters=[
            OpenApiParameter("status", str),
            OpenApiParameter("blood_group", str),
            OpenApiParameter("component", str),
            OpenApiParameter("expiring_within", int),
            OpenApiParameter("search", str),
        ],
        tags=["stock"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        expiring = p.get("expiring_within")
        return selectors.unit_list(
            status=p.get("status") or None,
            blood_group=p.get("blood_group") or None,
            component=p.get("component") or None,
            expiring_within=int(expiring) if expiring and expiring.isdigit() else None,
            search=p.get("search") or None,
            today=timezone.localdate(),
        )


class UnitDiscardView(APIView):
    """Discard a unit (confirmation + reason in the UI; audited)."""

    permission_classes = [IsStaff]

    @extend_schema(request=DiscardSerializer, responses={200: BloodUnitSerializer}, tags=["stock"])
    def post(self, request: Request, pk: int) -> Response:
        unit = get_object_or_404(BloodUnit, pk=pk)
        payload = DiscardSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        unit = InventoryService(actor=request.user).discard(unit, reason=payload.validated_data["reason"])  # type: ignore[arg-type]
        return Response(BloodUnitSerializer(unit).data)
