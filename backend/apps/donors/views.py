"""Donor endpoints.

    POST /api/donors/register/    public, throttled (S-03; FR-07, FR-10, FR-11)
    POST /api/eligibility/check/  public, anonymous, nothing stored (S-02)
"""
from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic

from .eligibility import EligibilityAnswers, evaluate_eligibility
from .serializers import (
    DonorRegisteredSerializer,
    DonorRegistrationSerializer,
    EligibilityAnswersSerializer,
    EligibilityResultSerializer,
)
from .services import DonorRegistrationService, registration_from


class DonorRegisterView(APIView):
    """Create a donor account. Anonymous callers only need the form; spam is rate-limited."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "public_forms"

    @extend_schema(request=DonorRegistrationSerializer, responses={201: DonorRegisteredSerializer}, tags=["donors"])
    def post(self, request: Request) -> Response:
        """Validate shape, then let the service enforce the business rules."""
        payload = DonorRegistrationSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        donor = DonorRegistrationService().register(registration_from(payload.validated_data))
        return Response({"donor_code": donor.donor_code}, status=status.HTTP_201_CREATED)


class EligibilityCheckView(APIView):
    """Run the eligibility rules on anonymous answers."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []

    @extend_schema(request=EligibilityAnswersSerializer, responses={200: EligibilityResultSerializer}, tags=["donors"])
    def post(self, request: Request) -> Response:
        """Return status, reasons and next eligible date."""
        payload = EligibilityAnswersSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        answers = EligibilityAnswers(
            age=data["age"],
            weight_kg=data["weight_kg"],
            last_donation=data["last_donation"],
            feels_well=data["feels_well"],
            antibiotics_last_7_days=data["antibiotics_last_7_days"],
            recent=tuple(data["recent"]),
            conditions=tuple(data["conditions"]),
        )
        result = evaluate_eligibility(answers, today=timezone.localdate())
        return Response(EligibilityResultSerializer(result).data)
