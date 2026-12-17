"""Admin endpoints (S-50…S-56). Admins only (IsAdmin); every write is audited.

GET        /api/dashboard/admin/                      S-50 KPIs and 6-month trend
GET        /api/admin/forecasts/                      S-51 stored forecasts (never computed here)
GET        /api/admin/reports/monthly/                S-52 12-month report (?format=csv for a CSV file)
GET|POST   /api/admin/users/                          S-53 list / create (invite) users
PATCH      /api/admin/users/<id>/                     S-53 change role, (de)activate
GET        /api/admin/donors/pending/                 S-53 donors waiting for verification
POST       /api/admin/donors/<code>/verify/           S-53 verify a donor
GET|PATCH  /api/admin/settings/                       S-54 centre info, contact, alert radius, thresholds
GET|POST   /api/admin/vans/   PATCH /api/admin/vans/<code>/   S-54 van codes
GET        /api/admin/audit-log/                      S-55 read-only, ?actor=&action=&date_from=&date_to=
GET        /api/admin/messages/                       S-56 WhatsApp/email log, ?status=&channel=&date_from=&date_to=
GET|POST   /api/jobs/demand-history/  /api/jobs/forecasts/   S-51 GitHub Actions (X-Jobs-Token)
"""

from __future__ import annotations

from datetime import date

from django.conf import settings
from django.http import HttpResponse
from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, OpenApiTypes, extend_schema
from rest_framework import generics
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasJobsToken, IsAdmin
from apps.ai_agents import forecasting
from apps.core.exceptions import ValidationFailed
from apps.places.models import MobileUnit

from . import admin_portal as portal
from .admin_serializers import (
    AdminKpiSerializer,
    AdminUserSerializer,
    AuditRowSerializer,
    CentreSerializer,
    ForecastsSerializer,
    ForecastUploadSerializer,
    MessageRowSerializer,
    MonthRowSerializer,
    NewUserSerializer,
    PendingDonorSerializer,
    SettingsSerializer,
    UserChangesSerializer,
    VanSerializer,
)

DATE_PARAMS = [OpenApiParameter("date_from", OpenApiTypes.DATE), OpenApiParameter("date_to", OpenApiTypes.DATE)]


def _day(value: str | None, field: str) -> date | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ValidationFailed(details={"fields": {field: ["Use YYYY-MM-DD."]}}) from exc


class AdminKpiView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: AdminKpiSerializer}, tags=["admin"])
    def get(self, request: Request) -> Response:
        return Response(AdminKpiSerializer(portal.admin_kpis(timezone.localdate())).data)


class AdminForecastView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: ForecastsSerializer}, tags=["admin"])
    def get(self, request: Request) -> Response:
        rows = forecasting.latest_forecasts()
        maes = [float(r.mae) for r in rows if r.mae is not None]
        models = sorted({r.model for r in rows})
        data = {
            "run_date": rows[0].run_date if rows else None,
            "model": models[0] if len(models) == 1 else ("mixed" if models else None),
            "mean_mae": round(sum(maes) / len(maes), 3) if maes else None,
            "rows": rows,
        }
        context = {"recent": forecasting.recent_demand(timezone.localdate())}
        return Response(ForecastsSerializer(data, context=context).data)


class MonthlyReportView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(
        parameters=[OpenApiParameter("export", str, enum=["csv", "xlsx"])],
        responses={200: MonthRowSerializer(many=True)},
        tags=["admin"],
    )
    def get(self, request: Request) -> Response | HttpResponse:
        today = timezone.localdate()
        if request.query_params.get("export") == "csv":
            response = HttpResponse(portal.monthly_report_csv(today), content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = f'attachment; filename="blood-bank-report-{today:%Y-%m}.csv"'
            return response
        if request.query_params.get("export") == "xlsx":
            response = HttpResponse(
                portal.monthly_report_xlsx(today),
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
            response["Content-Disposition"] = f'attachment; filename="blood-bank-report-{today:%Y-%m}.xlsx"'
            return response
        return Response(MonthRowSerializer(portal.monthly_report(today), many=True).data)


class UserListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AdminUserSerializer
    ordering_fields = ["username", "role", "date_joined", "last_login"]

    @extend_schema(
        parameters=[OpenApiParameter("role", str), OpenApiParameter("active", str), OpenApiParameter("search", str)],
        tags=["admin"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return portal.user_list(role=p.get("role") or None, active=p.get("active"), search=p.get("search") or None)

    @extend_schema(request=NewUserSerializer, responses={201: AdminUserSerializer}, tags=["admin"])
    def post(self, request: Request) -> Response:
        form = NewUserSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        user = portal.UserAdminService(actor=request.user).create(portal.NewUser(**form.validated_data))  # type: ignore[arg-type]
        return Response(AdminUserSerializer(user).data, status=201)


class UserDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=UserChangesSerializer, responses={200: AdminUserSerializer}, tags=["admin"])
    def patch(self, request: Request, pk: int) -> Response:
        form = UserChangesSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        user = portal.UserAdminService(actor=request.user).update(  # type: ignore[arg-type]
            portal.user_by_id(pk), portal.UserChanges(**form.validated_data)
        )
        return Response(AdminUserSerializer(user).data)


class PendingDonorListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = PendingDonorSerializer

    @extend_schema(tags=["admin"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        return portal.pending_donors()


class VerifyDonorView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=None, responses={200: PendingDonorSerializer}, tags=["admin"])
    def post(self, request: Request, code: str) -> Response:
        donor = portal.UserAdminService(actor=request.user).verify_donor(code)  # type: ignore[arg-type]
        return Response(PendingDonorSerializer(donor).data)


def _settings_payload() -> dict[str, object]:
    data = portal.current_settings()
    return {**data, "centre": CentreSerializer(data["centre"]).data if data["centre"] else None}


class SettingsView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: SettingsSerializer}, tags=["admin"])
    def get(self, request: Request) -> Response:
        return Response(_settings_payload())

    @extend_schema(request=SettingsSerializer, responses={200: SettingsSerializer}, tags=["admin"])
    def patch(self, request: Request) -> Response:
        form = SettingsSerializer(data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        portal.SettingsService(actor=request.user).update(dict(form.validated_data))  # type: ignore[arg-type]
        return Response(_settings_payload())


class VanListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = VanSerializer
    queryset = MobileUnit.objects.order_by("code")

    @extend_schema(tags=["admin"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    @extend_schema(request=VanSerializer, responses={201: VanSerializer}, tags=["admin"])
    def post(self, request: Request) -> Response:
        form = VanSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        van = portal.SettingsService(actor=request.user).save_van(dict(form.validated_data))  # type: ignore[arg-type]
        return Response(VanSerializer(van).data, status=201)


class VanDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=VanSerializer, responses={200: VanSerializer}, tags=["admin"])
    def patch(self, request: Request, code: str) -> Response:
        form = VanSerializer(data=request.data, partial=True)
        form.is_valid(raise_exception=True)
        data = {k: v for k, v in form.validated_data.items() if k != "code"}
        van = portal.SettingsService(actor=request.user).save_van(data, code=code)  # type: ignore[arg-type]
        return Response(VanSerializer(van).data)


class AuditLogView(generics.ListAPIView):
    """Read-only on purpose: there is no write endpoint for the audit log."""

    permission_classes = [IsAdmin]
    serializer_class = AuditRowSerializer

    @extend_schema(
        parameters=[OpenApiParameter("actor", str), OpenApiParameter("action", str), *DATE_PARAMS], tags=["admin"]
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        response = super().get(request, *args, **kwargs)
        response.data["action_groups"] = portal.audit_action_groups()  # type: ignore[index]
        return response

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return portal.audit_log(
            actor=p.get("actor") or None,
            action=p.get("action") or None,
            date_from=_day(p.get("date_from"), "date_from"),
            date_to=_day(p.get("date_to"), "date_to"),
        )


class MessageLogView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = MessageRowSerializer

    @extend_schema(
        parameters=[OpenApiParameter("status", str), OpenApiParameter("channel", str), *DATE_PARAMS], tags=["admin"]
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        response = super().get(request, *args, **kwargs)
        response.data["counts"] = portal.message_counts()  # type: ignore[index]
        response.data["demo_mode"] = settings.DEMO_MODE  # type: ignore[index]
        return response

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return portal.message_log(
            status=p.get("status") or None,
            channel=p.get("channel") or None,
            date_from=_day(p.get("date_from"), "date_from"),
            date_to=_day(p.get("date_to"), "date_to"),
        )


# --- S-51: GitHub Actions runs the trained model (ai/forecasting/daily.py) -------------------


class DemandHistoryView(APIView):
    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(responses={200: OpenApiTypes.OBJECT}, tags=["platform"])
    def get(self, request: Request) -> Response:
        history = forecasting.demand_history(timezone.localdate())
        return Response({"groups": {g: [[d.isoformat(), u] for d, u in s] for g, s in history.items()}})


class ForecastUploadView(APIView):
    permission_classes = [HasJobsToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=ForecastUploadSerializer, responses={200: OpenApiTypes.OBJECT}, tags=["platform"])
    def post(self, request: Request) -> Response:
        form = ForecastUploadSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        stored = forecasting.ForecastService().store(form.validated_data["forecasts"], run_date=timezone.localdate())
        return Response({"stored": stored})
