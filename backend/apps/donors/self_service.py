"""Donor self-service (term-2 features), the logged-in donor's own data only.

FR-49 booking
    GET  /api/me/appointments/              my bookings + the bookable centres and days
    POST /api/me/appointments/              {centre, day, slot} -> a booking code
    POST /api/me/appointments/<code>/cancel/
    GET  /api/appointments/?day=YYYY-MM-DD  staff: who is booked that day
FR-51 "your blood's journey"
    GET  /api/me/journey/                   where each of my last donations is now
FR-57 privacy centre (Egyptian Personal Data Protection Law 151/2020)
    GET  /api/me/privacy/                   who opened my file (role + date) and my deletion request
    GET  /api/me/export/                    download all my data (JSON)
    POST /api/me/delete-request/            ask the blood bank to erase my account
"""

from __future__ import annotations

import secrets
from datetime import date, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Count
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema
from rest_framework import serializers
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsDonor, IsStaff
from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.models import AuditLog
from apps.core.services import BaseService
from apps.notifications.services import NotificationService
from apps.places.models import Centre

from . import portal
from .models import Appointment, Donor

#: Bookings open for the next 30 days (from tomorrow).
BOOKING_DAYS = 30


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


def bookable_centres() -> list[Centre]:
    """Centres that take bookings: our own main centre(s) only (real centres are not ours to book)."""
    return list(Centre.objects.filter(is_active=True, type=Centre.Type.MAIN_CENTRE).order_by("pk"))


class BookingService(BaseService):
    @transaction.atomic
    def book(self, donor: Donor, *, centre_id: int, day: date, slot: str) -> Appointment:
        today = timezone.localdate()
        centre = next((c for c in bookable_centres() if c.pk == centre_id), None)
        if centre is None:
            raise _field_error("centre", "Choose one of the listed centres.")
        if not today < day <= today + timedelta(days=BOOKING_DAYS):
            raise _field_error("day", f"Choose a day in the next {BOOKING_DAYS} days.")
        next_date = portal.eligibility(donor, today)["next_eligible_date"]
        if next_date and day < next_date:  # type: ignore[operator]
            raise _field_error("day", f"You can donate again from {next_date}.")
        taken = Appointment.objects.filter(centre=centre, day=day, slot=slot, status=Appointment.Status.BOOKED)
        if taken.count() >= Appointment.SLOT_CAPACITY:
            raise _field_error("slot", "This time is full. Choose another.")
        try:
            appointment = Appointment.objects.create(
                donor=donor, centre=centre, day=day, slot=slot, code=f"BK-{secrets.token_hex(3).upper()}"
            )
        except IntegrityError as exc:
            raise Conflict("You already have a booking. Cancel it first.", code="already_booked") from exc
        self.audit("appointment.booked", target=appointment, day=str(day), slot=slot)
        return appointment

    @transaction.atomic
    def cancel(self, appointment: Appointment) -> Appointment:
        if appointment.status != Appointment.Status.BOOKED:
            raise Conflict("This booking is already closed.", code="booking_closed")
        appointment.status = Appointment.Status.CANCELLED
        appointment.save(update_fields=["status", "updated_at"])
        self.audit("appointment.cancelled", target=appointment)
        return appointment


class AppointmentSerializer(serializers.ModelSerializer):
    centre = serializers.SerializerMethodField()

    class Meta:
        model = Appointment
        fields = ["code", "centre", "day", "slot", "status"]

    def get_centre(self, obj: Appointment) -> dict[str, object]:
        return {"id": obj.centre_id, "en": obj.centre.name_en, "ar": obj.centre.name_ar}


class BookingInputSerializer(serializers.Serializer):
    centre = serializers.IntegerField()
    day = serializers.DateField()
    slot = serializers.ChoiceField(choices=Appointment.Slot.choices)


class MyAppointmentsView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: dict}, tags=["donor"])
    def get(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        today = timezone.localdate()
        mine = donor.appointments.select_related("centre").order_by("-day")[:10]
        return Response(
            {
                "appointments": AppointmentSerializer(mine, many=True).data,
                "centres": [
                    {
                        "id": c.pk,
                        "en": c.name_en,
                        "ar": c.name_ar,
                        "address_en": c.address_en,
                        "address_ar": c.address_ar,
                    }
                    for c in bookable_centres()
                ],
                "first_day": str(
                    max(today + timedelta(days=1), portal.eligibility(donor, today)["next_eligible_date"] or today)
                ),  # type: ignore[type-var]
                "last_day": str(today + timedelta(days=BOOKING_DAYS)),
            }
        )

    @extend_schema(request=BookingInputSerializer, responses={201: AppointmentSerializer}, tags=["donor"])
    def post(self, request: Request) -> Response:
        payload = BookingInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        appointment = BookingService(actor=request.user).book(  # type: ignore[arg-type]
            portal.donor_of(request.user),  # type: ignore[arg-type]
            centre_id=data["centre"],
            day=data["day"],
            slot=data["slot"],
        )
        return Response(AppointmentSerializer(appointment).data, status=201)


class CancelAppointmentView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(request=None, responses={200: AppointmentSerializer}, tags=["donor"])
    def post(self, request: Request, code: str) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        appointment = get_object_or_404(Appointment, code=code, donor=donor)
        return Response(AppointmentSerializer(BookingService(actor=request.user).cancel(appointment)).data)  # type: ignore[arg-type]


class StaffAppointmentsView(APIView):
    """Staff: the day's bookings (name, code, group, slot) to prepare the desk."""

    permission_classes = [IsStaff]

    @extend_schema(responses={200: dict}, tags=["donors"])
    def get(self, request: Request) -> Response:
        try:
            day = date.fromisoformat(request.query_params.get("day", "")) if request.query_params.get("day") else None
        except ValueError:
            day = None
        day = day or timezone.localdate()
        rows = (
            Appointment.objects.filter(day=day, status=Appointment.Status.BOOKED)
            .select_related("donor__user", "centre")
            .order_by("slot", "created_at")
        )
        counts = dict(
            Appointment.objects.filter(day=day, status=Appointment.Status.BOOKED)
            .values_list("slot")
            .annotate(n=Count("pk"))
        )
        return Response(
            {
                "day": str(day),
                "counts": counts,
                "results": [
                    {
                        "code": a.code,
                        "slot": a.slot,
                        "donor_code": a.donor.donor_code,
                        "donor_name": a.donor.user.get_full_name(),
                        "blood_group": a.donor.blood_group or None,
                        "centre": {"en": a.centre.name_en, "ar": a.centre.name_ar},
                    }
                    for a in rows
                ],
            }
        )


# --- FR-51 your blood's journey -------------------------------------------------------------------

#: Unit status -> the stage shown to the donor. Discarded and expired are both shown as "ended",
#: on purpose: a screening result is never revealed here (a doctor tells the donor in person).
JOURNEY_STAGE = {
    "quarantine": "testing",
    "available": "ready",
    "held": "ready",  # set aside for a minute by the live demo (S-61)
    "reserved": "matched",
    "issued": "helped",
    "discarded": "ended",
    "expired": "ended",
}


class JourneyView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: dict}, tags=["donor"])
    def get(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        rows = []
        for donation in donor.donations.select_related("unit").order_by("-donated_on")[:5]:
            unit = getattr(donation, "unit", None)
            rows.append(
                {
                    "donated_on": donation.donated_on,
                    "stage": JOURNEY_STAGE.get(unit.status, "testing") if unit else "testing",
                }
            )
        helped = sum(1 for r in rows if r["stage"] == "helped")
        return Response({"donations": rows, "helped": helped})


# --- FR-57 privacy centre ---------------------------------------------------------------------------


class PrivacyView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: dict}, tags=["donor"])
    def get(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        log = (
            AuditLog.objects.filter(action="donor.viewed", details__donor_code=donor.donor_code)
            .select_related("actor")
            .order_by("-created_at")[:20]
        )
        return Response(
            {
                # Roles only: the donor sees that "blood bank staff" opened the file, and when.
                "access_log": [
                    {"at": row.created_at, "role": row.actor.role if row.actor else "system"} for row in log
                ],
                "deletion_requested_at": donor.deletion_requested_at,
            }
        )


def export_data(donor: Donor) -> dict[str, object]:
    """Everything we hold about the donor, readable (the national ID only masked)."""
    user = donor.user
    return {
        "exported_at": timezone.now().isoformat(),
        "account": {
            "username": user.username,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email": user.email,
            "phone": user.phone,
            "preferred_language": user.preferred_language,
            "date_joined": user.date_joined.isoformat(),
        },
        "donor": {
            "donor_code": donor.donor_code,
            "national_id": donor.masked_national_id,
            "birth_date": str(donor.birth_date),
            "sex": donor.sex,
            "governorate": donor.governorate,
            "blood_group": donor.blood_group,
            "approximate_location": (
                {"latitude": str(donor.latitude), "longitude": str(donor.longitude)} if donor.latitude else None
            ),
        },
        "messages_consent": {
            "consent_messages": donor.consent_messages,
            "notify_whatsapp": donor.notify_whatsapp,
            "notify_email": donor.notify_email,
            "history": [
                {"at": r.recorded_at.isoformat(), "consent": r.consent_messages, "source": r.source}
                for r in donor.consent_records.all()
            ],
        },
        "donations": [
            {"date": str(d.donated_on), "place": d.place_label, "volume_ml": d.volume_ml}
            for d in donor.donations.order_by("-donated_on")
        ],
        "appointments": [
            {"code": a.code, "day": str(a.day), "slot": a.slot, "status": a.status} for a in donor.appointments.all()
        ],
        "messages_received": [
            {"at": m.created_at.isoformat(), "channel": m.channel, "status": m.status, "text": m.body}
            for m in donor.messages.order_by("-created_at")[:100]
        ],
    }


class ExportView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(responses={200: dict}, tags=["donor"])
    def get(self, request: Request) -> HttpResponse:
        import json

        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        BaseService(actor=request.user).audit("donor.exported_own_data", target=donor)  # type: ignore[arg-type]
        body = json.dumps(export_data(donor), ensure_ascii=False, indent=2)
        response = HttpResponse(body, content_type="application/json; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="my-blood-bank-data-{donor.donor_code}.json"'
        return response


class DeleteRequestView(APIView):
    permission_classes = [IsDonor]

    @extend_schema(request=None, responses={200: dict}, tags=["donor"])
    def post(self, request: Request) -> Response:
        donor = portal.donor_of(request.user)  # type: ignore[arg-type]
        if donor.deletion_requested_at is None:
            donor.deletion_requested_at = timezone.now()
            donor.save(update_fields=["deletion_requested_at", "updated_at"])
            BaseService(actor=request.user).audit("donor.deletion_requested", target=donor)  # type: ignore[arg-type]
            NotificationService.notify_users(
                User.objects.filter(role=User.Role.ADMIN, is_active=True),
                kind="deletion_request",
                title=(
                    f"Donor {donor.donor_code} asks to delete their data",
                    f"المتبرع {donor.donor_code} يطلب حذف بياناته",
                ),
                body=(
                    "Erase the personal details within 30 days; keep the donation records (traceability).",
                    "احذف البيانات الشخصية خلال 30 يومًا، مع الاحتفاظ بسجلات التبرع (للتتبّع).",
                ),
                link="/dashboard/admin/users",
            )
        return Response({"deletion_requested_at": donor.deletion_requested_at})
