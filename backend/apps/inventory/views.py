"""Public stock endpoint: GET /api/stock/needs/ (which groups are needed now). No unit-level data."""
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic

from .selectors import blood_needs


class BloodNeedSerializer(serializers.Serializer):
    """`{"group": "O-", "status": "critical"}` (frontend `BloodNeed`)."""

    group = serializers.CharField(source="blood_group")
    status = serializers.CharField()


class BloodNeedsView(APIView):
    """Groups running low, for the home page's "Blood needed now" card."""

    permission_classes = [IsPublic]

    @extend_schema(responses={200: BloodNeedSerializer(many=True)}, tags=["stock"])
    def get(self, request: Request) -> Response:
        return Response(BloodNeedSerializer(blood_needs(), many=True).data)
