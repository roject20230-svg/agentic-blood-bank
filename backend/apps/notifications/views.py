"""Notification and outreach endpoints.

GET  /api/notifications/                  own, paginated (?unread=1)
GET  /api/notifications/unread-count/     own
POST /api/notifications/read/             own: {"ids": [...]} or {} for all
GET  /api/outreach/                       staff (?status=draft)
POST /api/outreach/                       staff: propose for a blood group
GET  /api/outreach/<id>/                  staff: with recipients
POST /api/outreach/<id>/approve/          staff: human approval → messages queued
POST /api/outreach/<id>/reject/           staff
"""

from __future__ import annotations

from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema, inline_serializer
from rest_framework import generics, serializers, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsAuthenticatedUser, IsStaff

from . import selectors
from .models import Notification, OutreachCampaign
from .serializers import (
    CampaignDetailSerializer,
    CampaignSerializer,
    MarkReadSerializer,
    NotificationSerializer,
    ProposeSerializer,
    ReasonSerializer,
)
from .services import NotificationService, OutreachService


class NotificationListView(generics.ListAPIView):
    permission_classes = [IsAuthenticatedUser]
    serializer_class = NotificationSerializer

    def get_queryset(self):  # type: ignore[no-untyped-def]
        if getattr(self, "swagger_fake_view", False):  # schema generation has no logged-in user
            return Notification.objects.none()
        return selectors.notification_list(
            user=self.request.user, unread_only=self.request.query_params.get("unread") == "1"
        )  # type: ignore[arg-type]


class UnreadCountView(APIView):
    permission_classes = [IsAuthenticatedUser]

    @extend_schema(
        responses={200: inline_serializer("UnreadCount", {"count": serializers.IntegerField()})}, tags=["notifications"]
    )
    def get(self, request: Request) -> Response:
        return Response({"count": selectors.unread_count(user=request.user)})  # type: ignore[arg-type]


class MarkReadView(APIView):
    permission_classes = [IsAuthenticatedUser]

    @extend_schema(
        request=MarkReadSerializer,
        responses={200: inline_serializer("MarkedRead", {"updated": serializers.IntegerField()})},
        tags=["notifications"],
    )
    def post(self, request: Request) -> Response:
        payload = MarkReadSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        updated = NotificationService.mark_read(request.user, ids=payload.validated_data.get("ids"))  # type: ignore[arg-type]
        return Response({"updated": updated})


class CampaignListView(generics.ListAPIView):
    """Outreach proposals, newest first; POST proposes one for a blood group."""

    permission_classes = [IsStaff]
    serializer_class = CampaignSerializer

    @extend_schema(parameters=[OpenApiParameter("status", str)], tags=["outreach"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        return selectors.campaign_list(status=self.request.query_params.get("status") or None)

    @extend_schema(request=ProposeSerializer, responses={201: CampaignSerializer}, tags=["outreach"])
    def post(self, request: Request) -> Response:
        payload = ProposeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        group = payload.validated_data["blood_group"]
        campaign = OutreachService(actor=request.user).propose(  # type: ignore[arg-type]
            blood_group=group,
            reason=(f"Requested by staff for {group}", f"طلب من الفريق لفصيلة {group}"),
            proposed_by="staff",
        )
        return Response(
            CampaignSerializer(selectors.campaign_list().get(pk=campaign.pk)).data, status=status.HTTP_201_CREATED
        )


class CampaignDetailView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(responses={200: CampaignDetailSerializer}, tags=["outreach"])
    def get(self, request: Request, pk: int) -> Response:
        campaign = get_object_or_404(selectors.campaign_list(), pk=pk)
        return Response(CampaignDetailSerializer(campaign).data)


class CampaignApproveView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(
        request=None,
        responses={200: inline_serializer("Approved", {"queued": serializers.IntegerField()})},
        tags=["outreach"],
    )
    def post(self, request: Request, pk: int) -> Response:
        campaign = get_object_or_404(OutreachCampaign, pk=pk)
        queued = OutreachService(actor=request.user).approve(campaign)  # type: ignore[arg-type]
        return Response({"queued": queued})


class CampaignRejectView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(request=ReasonSerializer, responses={200: CampaignSerializer}, tags=["outreach"])
    def post(self, request: Request, pk: int) -> Response:
        campaign = get_object_or_404(OutreachCampaign, pk=pk)
        payload = ReasonSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        OutreachService(actor=request.user).reject(campaign, reason=payload.validated_data["reason"])  # type: ignore[arg-type]
        return Response(CampaignSerializer(selectors.campaign_list().get(pk=pk)).data)
