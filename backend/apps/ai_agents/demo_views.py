"""S-62 live demo endpoints. Admins only, and only while DEMO_MODE is on.

GET    /api/admin/demo-show/            enabled?, the groups to choose from, the running show
POST   /api/admin/demo-show/            {"blood_group": "O+"} start
DELETE /api/admin/demo-show/            end and restore
POST   /api/admin/demo-show/whatsapp/   send the show's message to the team's own test phones
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAdmin
from apps.core.exceptions import Conflict
from apps.core.reference import BloodGroup
from apps.notifications import whatsapp

from . import demo_show


class StartSerializer(serializers.Serializer):
    blood_group = serializers.ChoiceField(choices=BloodGroup.choices)


def _payload() -> dict[str, object]:
    enabled = demo_show.is_enabled()
    show = demo_show.current_show() if enabled else None
    return {
        "enabled": enabled,
        "groups": demo_show.group_options() if enabled and show is None else [],
        "show": demo_show.show_result(show) if show else None,
        "whatsapp_ready": whatsapp.is_configured(),
    }


class DemoShowView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(responses={200: dict}, tags=["admin"])
    def get(self, request: Request) -> Response:
        demo_show.end_if_overdue()
        return Response(_payload())

    @extend_schema(request=StartSerializer, responses={201: dict}, tags=["admin"])
    def post(self, request: Request) -> Response:
        form = StartSerializer(data=request.data)
        form.is_valid(raise_exception=True)
        demo_show.DemoShowService(actor=request.user).start(form.validated_data["blood_group"])  # type: ignore[arg-type]
        return Response(_payload(), status=201)

    @extend_schema(responses={200: dict}, tags=["admin"])
    def delete(self, request: Request) -> Response:
        demo_show.DemoShowService(actor=request.user).end()  # type: ignore[arg-type]
        return Response(_payload())


class DemoShowWhatsAppView(APIView):
    permission_classes = [IsAdmin]

    @extend_schema(request=None, responses={200: dict}, tags=["admin"])
    def post(self, request: Request) -> Response:
        show = demo_show.current_show() if demo_show.is_enabled() else None
        text = demo_show.show_result(show)["message_text"] if show else None
        if not text:
            raise Conflict("Start the live demo first.", code="demo_not_running")
        lang = "en" if request.query_params.get("lang") == "en" else "ar"
        return Response(whatsapp.send_to_team(text=text[lang]))
