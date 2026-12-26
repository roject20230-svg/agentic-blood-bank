"""WhatsApp by QR code (S-63).

GET    /api/admin/whatsapp/link/        admin: state + QR code
POST   /api/admin/whatsapp/link/        admin: {"action": "link" | "logout" | "test"}
POST   /api/whatsapp-link/sync/         the bridge program (X-Link-Token)
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasWhatsAppLinkToken, IsAdmin
from apps.core.exceptions import Conflict
from apps.core.services import BaseService

from . import whatsapp_link
from .models import WhatsAppLink


class LinkActionSerializer(serializers.Serializer):
    action = serializers.ChoiceField(choices=["link", "logout", "test"])


class JobResultSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    error = serializers.CharField(max_length=60, allow_blank=True)


class LinkSyncSerializer(serializers.Serializer):
    state = serializers.ChoiceField(choices=WhatsAppLink.State.choices)
    qr = serializers.RegexField(r"^(data:image/png;base64,[A-Za-z0-9+/=]+)?$", max_length=20_000, allow_blank=True)
    phone = serializers.RegexField(r"^\d{0,15}$", allow_blank=True)
    busy = serializers.BooleanField(default=False)
    results = JobResultSerializer(many=True, max_length=50)


class WhatsAppLinkView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: dict}, tags=["admin"])
    def get(self, request: Request) -> Response:
        # The QR code links whoever scans it: never cached anywhere.
        return Response(whatsapp_link.status(), headers={"Cache-Control": "no-store"})

    @extend_schema(request=LinkActionSerializer, responses={200: dict}, tags=["admin"])
    def post(self, request: Request) -> Response:
        payload = LinkActionSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        action = payload.validated_data["action"]
        state = whatsapp_link.status()["state"]
        if state in ("not_configured", "offline") or (action == "test" and state != "connected"):
            raise Conflict("The WhatsApp program is not connected.", code="whatsapp_not_connected")
        if action == "test":
            whatsapp_link.enqueue_test()
        else:
            whatsapp_link.command(action)
        BaseService(actor=request.user).audit(f"settings.whatsapp_{action}")  # type: ignore[arg-type]
        return Response(whatsapp_link.status(), headers={"Cache-Control": "no-store"})


class WhatsAppLinkSyncView(APIView):
    """Called by whatsapp-bridge/ every few seconds. It returns donors' phones, so the token is required."""

    permission_classes = [HasWhatsAppLinkToken]
    authentication_classes: list[type] = []
    throttle_classes: list[type] = []

    @extend_schema(request=LinkSyncSerializer, responses={200: dict}, tags=["platform"])
    def post(self, request: Request) -> Response:
        payload = LinkSyncSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        return Response(whatsapp_link.sync(**payload.validated_data))
