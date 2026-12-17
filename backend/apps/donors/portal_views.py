"""Donor dashboard endpoints (S-10…S-12; FR-10, FR-11). The donor's own data only.

GET   /api/me/donor/                         S-10 home: eligibility, next date, alerts, nearest places
GET   /api/me/donations/                     S-11 history
GET   /api/me/donations/<id>/certificate/    S-11 certificate (another donor's id answers 404)
GET   /api/me/preferences/                   S-12 channels, quiet hours, pause, consent (+ history)
PATCH /api/me/preferences/                   S-12 update (consent changes are timestamped)
"""

from __future__ import annotations

from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import generics, serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsDonor

from . import portal
from .portal_serializers import (
    CertificateSerializer,
    DonorHomeSerializer,
    OwnDonationSerializer,
    PreferencesSerializer,
    PreferencesUpdateSerializer,
)


class DonorHomeView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: DonorHomeSerializer}, tags=["donor"])
    def get(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        return Response(DonorHomeSerializer(portal.donor_home(donor, timezone.localdate())).data)


class OwnDonationListView(generics.ListAPIView):
    permission_classes = [IsDonor]
    serializer_class = OwnDonationSerializer

    @extend_schema(tags=["donor"])
    def get(self, request: Request, *args: object, **kwargs: object) -> Response:
        return super().get(request, *args, **kwargs)

    def get_queryset(self):  # type: ignore[no-untyped-def]
        return portal.own_donations(portal.donor_of(self.request.user))  # type: ignore[arg-type]


class CertificateView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: CertificateSerializer}, tags=["donor"])
    def get(self, request: Request, pk: int) -> Response:
        donation = portal.own_donation(portal.donor_of(request.user), pk)  # type: ignore[arg-type]
        return Response(CertificateSerializer(donation).data)


class PreferencesView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: PreferencesSerializer}, tags=["donor"])
    def get(self, request: Request) -> Response:
        return Response(PreferencesSerializer(portal.donor_of(request.user)).data)  # type: ignore[arg-type]

    @extend_schema(request=PreferencesUpdateSerializer, responses={200: PreferencesSerializer}, tags=["donor"])
    def patch(self, request: Request) -> Response:
        payload = PreferencesUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        donor = portal.DonorPreferencesService(actor=request.user).update(  # type: ignore[arg-type]
            portal.donor_of(request.user),  # type: ignore[arg-type]
            portal.Preferences(**payload.validated_data),
        )
        return Response(PreferencesSerializer(donor).data)


class LocationInputSerializer(serializers.Serializer):
    latitude = serializers.FloatField(min_value=21.5, max_value=32.0)  # Egypt only
    longitude = serializers.FloatField(min_value=24.5, max_value=37.5)


class LocationView(APIView):
    """FR-47: the donor shares an approximate location (rounded to ~1 km) for nearby urgent alerts.

    PUT    /api/me/location/   {latitude, longitude} -> stored rounded
    DELETE /api/me/location/   forget it (the governorate is used again)
    """

    permission_classes = [IsDonor]

    @extend_schema(request=LocationInputSerializer, responses={200: dict}, tags=["donor"])
    def put(self, request: Request) -> Response:
        from apps.core.geo import round_location

        payload = LocationInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        donor.latitude, donor.longitude = round_location(
            payload.validated_data["latitude"], payload.validated_data["longitude"]
        )
        donor.save(update_fields=["latitude", "longitude", "updated_at"])
        return Response({"latitude": str(donor.latitude), "longitude": str(donor.longitude)})

    @extend_schema(responses={204: None}, tags=["donor"])
    def delete(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        donor.latitude = donor.longitude = None
        donor.save(update_fields=["latitude", "longitude", "updated_at"])
        return Response(status=204)
