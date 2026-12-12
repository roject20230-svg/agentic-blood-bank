"""Team account requests (FR-02b).

POST  /api/access-requests/                          S-04d public form (throttled, neutral answer)
GET   /api/admin/access-requests/?status=            S-58 admin queue
GET   /api/admin/access-requests/<code>/             S-58 one request, with the official number to call
POST  /api/admin/access-requests/<code>/verify/      S-58 step 1: record the call to the official number
POST  /api/admin/access-requests/<code>/approve/     S-58 step 2: create the account + email the invitation
POST  /api/admin/access-requests/<code>/reject/      S-58 reject with a reason
"""

from __future__ import annotations

from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdmin, IsPublic

from . import access_requests as svc
from .models import AccessRequest

# --- Serializers ---------------------------------------------------------------------------------


class AccessRequestCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=5, max_length=120)
    job_title = serializers.CharField(min_length=2, max_length=80)
    role = serializers.ChoiceField(choices=AccessRequest.Role.choices)
    hospital = serializers.CharField(max_length=40, allow_blank=True, default="")
    department = serializers.CharField(max_length=80, allow_blank=True, default="")
    work_email = serializers.EmailField()
    work_phone = serializers.RegexField(r"^\+?[0-9 ]{8,16}$")
    licence_number = serializers.RegexField(r"^[0-9A-Za-z/-]{0,30}$", allow_blank=True, default="")
    preferred_language = serializers.ChoiceField(choices=["en", "ar"], default="ar")
    #: Honeypot: hidden in the page. People leave it empty; spam bots fill it.
    website = serializers.CharField(allow_blank=True, default="", write_only=True)
    accept_rules = serializers.BooleanField()

    def validate_accept_rules(self, value: bool) -> bool:
        if not value:
            raise serializers.ValidationError("You must accept that your workplace will be called to confirm.")
        return value


class AccessRequestReceiptSerializer(serializers.Serializer):
    code = serializers.CharField()


def _person(user) -> str:  # type: ignore[no-untyped-def]
    return (user.get_full_name() or user.username) if user else ""


class AccessRequestRowSerializer(serializers.ModelSerializer):
    hospital = serializers.SerializerMethodField()
    personal_email = serializers.SerializerMethodField()

    class Meta:
        model = AccessRequest
        fields = [
            "code", "full_name", "job_title", "role", "hospital", "work_email", "personal_email",
            "status", "created_at",
        ]  # fmt: skip

    def get_hospital(self, obj: AccessRequest) -> dict[str, str] | None:
        h = obj.hospital
        return {"slug": h.slug, "name_en": h.name_en, "name_ar": h.name_ar} if h else None

    def get_personal_email(self, obj: AccessRequest) -> bool:
        return svc.is_personal_email(obj.work_email)


class AccessRequestDetailSerializer(AccessRequestRowSerializer):
    official_phone = serializers.SerializerMethodField()
    licence_lookup_url = serializers.SerializerMethodField()
    verified_by = serializers.SerializerMethodField()
    decided_by = serializers.SerializerMethodField()
    account_username = serializers.SerializerMethodField()

    class Meta(AccessRequestRowSerializer.Meta):
        fields = [
            *AccessRequestRowSerializer.Meta.fields,
            "department", "work_phone", "licence_number", "preferred_language", "official_phone",
            "licence_lookup_url", "official_phone_called", "confirmed_by_name", "confirmed_by_title",
            "licence_checked", "verification_notes", "verified_by", "verified_at", "decided_by", "decided_at",
            "rejection_reason", "account_username",
        ]  # fmt: skip

    def get_official_phone(self, obj: AccessRequest) -> str:
        return svc.official_phone(obj)

    def get_licence_lookup_url(self, obj: AccessRequest) -> str:
        return svc.LICENCE_LOOKUP_URL

    def get_verified_by(self, obj: AccessRequest) -> str:
        return _person(obj.verified_by)

    def get_decided_by(self, obj: AccessRequest) -> str:
        return _person(obj.decided_by)

    def get_account_username(self, obj: AccessRequest) -> str:
        return obj.account.username if obj.account else ""


class VerificationSerializer(serializers.Serializer):
    confirmed = serializers.BooleanField()
    confirmed_by_name = serializers.CharField(max_length=120, allow_blank=True, default="")
    confirmed_by_title = serializers.CharField(max_length=80, allow_blank=True, default="")
    licence_checked = serializers.BooleanField(default=False)
    notes = serializers.CharField(max_length=1000, allow_blank=True, default="")


class ApproveSerializer(serializers.Serializer):
    username = serializers.RegexField(r"^[A-Za-z0-9_.-]{3,30}$")


class RejectSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=500)


# --- Views ---------------------------------------------------------------------------------------


class AccessRequestCreateView(APIView):
    """S-04d: anyone may ask; nobody gets access until an admin verifies and approves."""

    permission_classes = [IsPublic]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_forms"

    @extend_schema(
        request=AccessRequestCreateSerializer, responses={201: AccessRequestReceiptSerializer}, tags=["auth"]
    )
    def post(self, request: Request) -> Response:
        form = AccessRequestCreateSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        data = dict(form.validated_data)
        data.pop("accept_rules")
        if data.pop("website"):
            # A bot filled the hidden field: answer like a success, store nothing.
            return Response({"code": svc._new_code()}, status=201)
        code = svc.submit(svc.NewAccessRequest(**data))
        return Response(AccessRequestReceiptSerializer({"code": code}).data, status=201)


class AccessRequestListView(generics.ListAPIView):
    permission_classes = [IsAdmin]
    serializer_class = AccessRequestRowSerializer

    @extend_schema(parameters=[OpenApiParameter("status", str, enum=AccessRequest.Status.values)], tags=["admin"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        status = self.request.query_params.get("status") or None
        return svc.request_list(status if status in AccessRequest.Status.values else None)


class AccessRequestDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: AccessRequestDetailSerializer}, tags=["admin"])
    def get(self, request: Request, code: str) -> Response:
        return Response(AccessRequestDetailSerializer(svc.request_by_code(code)).data)


class AccessRequestVerifyView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=VerificationSerializer, responses={200: AccessRequestDetailSerializer}, tags=["admin"])
    def post(self, request: Request, code: str) -> Response:
        form = VerificationSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        done = svc.AccessRequestService(actor=request.user).verify(  # type: ignore[arg-type]
            svc.request_by_code(code), svc.Verification(**form.validated_data)
        )
        return Response(AccessRequestDetailSerializer(done).data)


class AccessRequestApproveView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=ApproveSerializer, responses={200: AccessRequestDetailSerializer}, tags=["admin"])
    def post(self, request: Request, code: str) -> Response:
        form = ApproveSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        done = svc.AccessRequestService(actor=request.user).approve(  # type: ignore[arg-type]
            svc.request_by_code(code), username=form.validated_data["username"]
        )
        return Response(AccessRequestDetailSerializer(done).data)


class AccessRequestRejectView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=RejectSerializer, responses={200: AccessRequestDetailSerializer}, tags=["admin"])
    def post(self, request: Request, code: str) -> Response:
        form = RejectSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        done = svc.AccessRequestService(actor=request.user).reject(  # type: ignore[arg-type]
            svc.request_by_code(code), reason=form.validated_data["reason"]
        )
        return Response(AccessRequestDetailSerializer(done).data)
