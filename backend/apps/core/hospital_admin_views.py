"""Admin: hospitals and their official phones / locations (S-59), and the email check (S-54).

GET   /api/admin/hospitals/            all hospitals (active and not)
POST  /api/admin/hospitals/            add a hospital
PATCH /api/admin/hospitals/<slug>/     edit (official phone, address, map location, active)
GET   /api/admin/email/                is an email provider configured? (never shows the password)
POST  /api/admin/email/test/           send a test email to the logged-in admin's address

Why: team access requests are verified by calling the hospital's OFFICIAL phone (FR-02b),
and urgent alerts are sent to donors near the hospital (FR-47), so both must be editable
by the admin, never by a requester.
"""

from __future__ import annotations

import logging
from decimal import Decimal

from django.conf import settings
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404
from django.utils.text import slugify
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdmin
from apps.blood_requests.models import Hospital
from apps.core.services import BaseService
from apps.core.validators import is_egyptian_mobile
from apps.notifications import whatsapp

logger = logging.getLogger(__name__)


class AuditAction:
    HOSPITAL_ADDED = "hospital.added"
    HOSPITAL_UPDATED = "hospital.updated"
    EMAIL_TESTED = "email.tested"
    WHATSAPP_TESTED = "whatsapp.tested"


def _is_phone(value: str) -> bool:
    digits = value.replace(" ", "").replace("-", "")
    return is_egyptian_mobile(digits) or (digits.isdigit() and digits.startswith("0") and 9 <= len(digits) <= 11)


class HospitalSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, max_length=40)
    latitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=Decimal("21.5"),
        max_value=Decimal("32.0"),
        required=False,
        allow_null=True,
    )
    longitude = serializers.DecimalField(
        max_digits=9,
        decimal_places=6,
        min_value=Decimal("24.5"),
        max_value=Decimal("37.5"),
        required=False,
        allow_null=True,
    )
    staff_count = serializers.SerializerMethodField()

    class Meta:
        model = Hospital
        fields = [
            "slug",
            "name_en",
            "name_ar",
            "phone",
            "governorate",
            "address_en",
            "address_ar",
            "latitude",
            "longitude",
            "is_active",
            "staff_count",
        ]

    def get_staff_count(self, obj: Hospital) -> int:
        return obj.staff.count()

    def validate_phone(self, value: str) -> str:
        if value and not _is_phone(value):
            raise serializers.ValidationError("Enter an Egyptian landline or mobile number.")
        return value.replace(" ", "").replace("-", "")

    def validate(self, attrs: dict) -> dict:
        lat = attrs.get("latitude", getattr(self.instance, "latitude", None))
        lng = attrs.get("longitude", getattr(self.instance, "longitude", None))
        if (lat is None) != (lng is None):
            raise serializers.ValidationError({"latitude": ["Give both latitude and longitude, or neither."]})
        return attrs


class HospitalListView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: HospitalSerializer(many=True)}, tags=["admin"])
    def get(self, request: Request) -> Response:
        return Response(HospitalSerializer(Hospital.objects.prefetch_related("staff"), many=True).data)

    @extend_schema(request=HospitalSerializer, responses={201: HospitalSerializer}, tags=["admin"])
    def post(self, request: Request) -> Response:
        payload = HospitalSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        base = data.pop("slug", "") or slugify(data["name_en"])[:36] or "hospital"
        slug, n = base, 2
        while Hospital.objects.filter(slug=slug).exists():
            slug, n = f"{base[:36]}-{n}", n + 1
        hospital = Hospital.objects.create(slug=slug, **data)
        BaseService(actor=request.user).audit(AuditAction.HOSPITAL_ADDED, target=hospital)  # type: ignore[arg-type]
        return Response(HospitalSerializer(hospital).data, status=201)


class HospitalDetailView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=HospitalSerializer, responses={200: HospitalSerializer}, tags=["admin"])
    def patch(self, request: Request, slug: str) -> Response:
        hospital = get_object_or_404(Hospital, slug=slug)
        payload = HospitalSerializer(hospital, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        payload.validated_data.pop("slug", None)  # the public id never changes
        hospital = payload.save()
        BaseService(actor=request.user).audit(  # type: ignore[arg-type]
            AuditAction.HOSPITAL_UPDATED, target=hospital, fields=sorted(request.data.keys())
        )
        return Response(HospitalSerializer(hospital).data)


def email_status() -> dict[str, object]:
    console = settings.EMAIL_BACKEND.endswith("console.EmailBackend")
    return {
        "configured": not console,
        "host": "" if console else settings.EMAIL_HOST,
        "from_email": settings.DEFAULT_FROM_EMAIL,
        "demo_mode": bool(getattr(settings, "DEMO_MODE", False)),
    }


def test_recipients(admin_email: str) -> list[str]:
    """Who gets the test email: the team's real addresses when they are set (MESSAGE_TEST_EMAILS).

    The demo admin's own address is admin@example.com: the provider accepts it and nobody receives it."""
    if settings.MESSAGE_TEST_EMAILS:
        return settings.MESSAGE_TEST_EMAILS[:5]
    fake = admin_email.lower().endswith(("@example.com", "@example.org", ".example"))
    return [admin_email] if admin_email and not fake else []


def masked_email(address: str) -> str:
    """"sara@gmail.com" -> "sa•••@gmail.com" (the demo admin account is shared)."""
    name, _, domain = address.partition("@")
    return f"{name[:2]}•••@{domain}"


class EmailStatusView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: dict}, tags=["admin"])
    def get(self, request: Request) -> Response:
        return Response(email_status())


class WhatsAppView(APIView):
    """The free WhatsApp test number: is it connected, and send the ready template to the team's phones."""

    permission_classes = [IsAdmin]

    @extend_schema(responses={200: dict}, tags=["admin"])
    def get(self, request: Request) -> Response:
        return Response(whatsapp.status())

    @extend_schema(request=None, responses={200: dict}, tags=["admin"])
    def post(self, request: Request) -> Response:
        result = whatsapp.send_to_team()
        if result["accepted"]:
            BaseService(actor=request.user).audit(  # type: ignore[arg-type]
                AuditAction.WHATSAPP_TESTED, target=request.user, accepted=result["accepted"]
            )
        return Response(result)


class EmailTestView(APIView):
    """Sends one short email to the team's addresses (or the admin's own), so the setup can be checked in a click.

    Always answers 200 with `sent` true/false and an `error` code, so the screen can explain it."""

    permission_classes = [IsAdmin]

    @extend_schema(request=None, responses={200: dict}, tags=["admin"])
    def post(self, request: Request) -> Response:
        status = email_status()
        addresses = test_recipients(request.user.email)  # type: ignore[union-attr]
        if not addresses:
            return Response({**status, "sent": False, "error": "no_admin_email"})
        if not status["configured"]:
            return Response({**status, "sent": False, "error": "not_configured"})
        try:
            send_mail(
                "Blood Bank · test email · رسالة تجريبية",
                "Email delivery works.\nالبريد الإلكتروني يعمل.",
                None,
                addresses,
            )
        except Exception as exc:  # noqa: BLE001 - show the reason to the admin, never a 500
            logger.warning("Test email failed: %s", exc)
            return Response({**status, "sent": False, "error": exc.__class__.__name__})
        BaseService(actor=request.user).audit(AuditAction.EMAIL_TESTED, target=request.user)  # type: ignore[arg-type]
        return Response({**status, "sent": True, "to": ", ".join(masked_email(a) for a in addresses)})
