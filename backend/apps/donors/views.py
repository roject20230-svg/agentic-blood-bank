"""Donor endpoints.

POST /api/donors/register/    public, throttled (S-03; FR-07, FR-10, FR-11)
POST /api/eligibility/check/  public, anonymous, nothing stored (S-02)
GET  /api/donors/                       staff: search/filter (S-31)
POST /api/donors/                       staff: register a walk-in donor (no duplicates, FR-07)
POST /api/donors/lookup/                staff: find by national ID (sent in the body, never the URL)
GET  /api/donors/<donor_code>/          staff: profile + donation history
POST /api/donations/                    staff: record a donation → unit in quarantine (S-32, FR-20)
"""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import generics, status
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.permissions import IsPublic, IsStaff
from apps.core.services import BaseService
from apps.inventory.serializers import BloodUnitSerializer

from . import selectors
from .eligibility import EligibilityAnswers, evaluate_eligibility
from .serializers import (
    DonationSerializer,
    DonorDetailSerializer,
    DonorListSerializer,
    DonorRegisteredSerializer,
    DonorRegistrationSerializer,
    EligibilityAnswersSerializer,
    EligibilityResultSerializer,
    LookupResultSerializer,
    NationalIdLookupSerializer,
    RecordDonationSerializer,
    StaffDonorRegistrationSerializer,
)
from .services import DonationService, DonorRegistrationService, Registration, find_by_national_id, registration_from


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
            sex=data.get("sex"),
        )
        result = evaluate_eligibility(answers, today=timezone.localdate())
        return Response(EligibilityResultSerializer(result).data)


class DonorListCreateView(generics.ListAPIView):
    """Staff donor list (?search=&blood_group=&governorate=&eligible=1&ordering=) and walk-in registration."""

    permission_classes = [IsStaff]
    serializer_class = DonorListSerializer
    ordering_fields = ["created_at", "last_donation", "donations_count", "donor_code"]

    @extend_schema(
        parameters=[
            OpenApiParameter("search", str),
            OpenApiParameter("blood_group", str),
            OpenApiParameter("governorate", str),
            OpenApiParameter("eligible", str),
        ],
        tags=["donors"],
    )
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        p = self.request.query_params
        return selectors.donor_list(
            search=p.get("search") or None,
            blood_group=p.get("blood_group") or None,
            governorate=p.get("governorate") or None,
            eligible_only=p.get("eligible") == "1",
        )

    @extend_schema(request=StaffDonorRegistrationSerializer, responses={201: DonorDetailSerializer}, tags=["donors"])
    def post(self, request: Request) -> Response:
        payload = StaffDonorRegistrationSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        donor = DonorRegistrationService(actor=request.user).register(  # type: ignore[arg-type]
            Registration(**payload.validated_data), by_staff=True
        )
        return Response(
            DonorDetailSerializer(selectors.donor_by_code(donor_code=donor.donor_code)).data,
            status=status.HTTP_201_CREATED,
        )


class DonorLookupView(APIView):
    """Is this national ID already registered? (FR-07, before registering at the desk)."""

    permission_classes = [IsStaff]

    @extend_schema(request=NationalIdLookupSerializer, responses={200: LookupResultSerializer}, tags=["donors"])
    def post(self, request: Request) -> Response:
        payload = NationalIdLookupSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        donor = find_by_national_id(payload.validated_data["national_id"])
        # Who searched donors by national ID is recorded (never the ID itself).
        BaseService(actor=request.user).audit(  # type: ignore[arg-type]
            "donor.looked_up", target=donor or "no_match", found=donor is not None
        )
        if donor is None:
            return Response({"found": False, "donor": None})
        return Response(
            {"found": True, "donor": DonorListSerializer(selectors.donor_by_code(donor_code=donor.donor_code)).data}
        )


class DonorDetailView(APIView):
    permission_classes = [IsStaff]

    @extend_schema(responses={200: DonorDetailSerializer}, tags=["donors"])
    def get(self, request: Request, donor_code: str) -> Response:
        donor = selectors.donor_by_code(donor_code=donor_code)
        # Privacy (Law 151/2020): every opening of a donor's file is recorded in the audit log,
        # and the donor can see who opened it (privacy centre).
        BaseService(actor=request.user).audit("donor.viewed", target=donor, donor_code=donor.donor_code)  # type: ignore[arg-type]
        return Response(DonorDetailSerializer(donor).data)


class RecordDonationView(APIView):
    """Record a donation and return it with the new unit (for the label, S-33)."""

    permission_classes = [IsStaff]

    @extend_schema(request=RecordDonationSerializer, responses={201: DonationSerializer}, tags=["donors"])
    def post(self, request: Request) -> Response:
        payload = RecordDonationSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = dict(payload.validated_data)
        donor = selectors.donor_by_code(donor_code=data.pop("donor_code"))
        data.setdefault("donated_on", timezone.localdate())
        result = DonationService(actor=request.user).record(donor, **data)  # type: ignore[arg-type]
        body = DonationSerializer(result.donation).data
        body["unit"] = BloodUnitSerializer(result.unit).data
        body["donor_code"] = donor.donor_code
        body["donor_name"] = donor.user.get_full_name()
        return Response(body, status=status.HTTP_201_CREATED)
