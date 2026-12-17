"""FR-47: urgent alerts go to donors near the hospital, name the hospital's blood bank,
and no donor gets more than one outreach message a week."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from apps.blood_requests.models import Hospital, UrgentRequest
from apps.core.geo import distance_km, round_location
from apps.core.models import CentreSettings
from apps.notifications.models import OutboundMessage, OutreachCampaign
from apps.notifications.services import OutreachService, eligible_donors_for

pytestmark = pytest.mark.django_db
CAIRO = (30.0315, 31.2288)  # Kasr Al Ainy
REASON = ("need", "حاجة")


@pytest.fixture
def urgent(db):
    hospital = Hospital.objects.create(
        slug="kasr-test",
        name_en="Kasr Al Ainy",
        name_ar="قصر العيني",
        governorate="cairo",
        address_en="Garden City",
        address_ar="جاردن سيتي",
        latitude=Decimal("30.031500"),
        longitude=Decimal("31.228800"),
    )
    return UrgentRequest.objects.create(
        code="UR-2026-11111",
        hospital=hospital,
        ward="ICU",
        blood_group="O-",
        component="whole_blood",
        units=2,
        urgency="critical",
        needed_by=timezone.now() + timedelta(hours=3),
        patient_ref="P1",
        contact_name="Dr",
        contact_phone="01000000000",
        doctor_confirmed=True,
        stage="verified",
    )


def _place(donor, lat, lng):
    donor.latitude, donor.longitude = Decimal(str(lat)), Decimal(str(lng))
    donor.save()
    return donor


def test_distance_and_rounding():
    assert 115 < distance_km(CAIRO, (31.2001, 29.9187)) < 190  # Cairo -> Alexandria
    assert round_location(30.04444, 31.23571) == (Decimal("30.04"), Decimal("31.24"))


def test_only_donors_within_the_radius_are_kept(make_donor):
    today = timezone.localdate()
    near = _place(make_donor("O-"), 30.05, 31.24)
    far = _place(make_donor("O-"), 31.20, 29.92)  # Alexandria
    picked = eligible_donors_for("O-", today=today, near=CAIRO, radius_km=25, governorate="cairo")
    assert near in picked and far not in picked


def test_urgent_message_names_the_hospital_and_code(make_donor, urgent):
    _place(make_donor("O-"), 30.05, 31.24)
    campaign = OutreachService().propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=REASON, urgent_request=urgent
    )
    assert "Kasr Al Ainy (Garden City)" in campaign.message_en and urgent.code in campaign.message_en
    assert "قصر العيني" in campaign.message_ar and "المركز الرئيسي" not in campaign.message_ar
    assert campaign.recipients.count() == 1


def test_radius_setting_is_used(make_donor, urgent):
    _place(make_donor("O-"), 30.30, 31.24)  # ~30 km north
    settings_row = CentreSettings.load()
    settings_row.alert_radius_km = 20
    settings_row.save()
    small = OutreachService().propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=REASON, urgent_request=urgent
    )
    settings_row.alert_radius_km = 50
    settings_row.save()
    large = OutreachService().propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=REASON, urgent_request=urgent
    )
    assert small.recipients.count() == 0 and large.recipients.count() == 1


def test_one_message_per_donor_per_week(make_donor, make_user):
    today = timezone.localdate()
    donor = make_donor("O-")
    first = OutreachService().propose(blood_group="O-", reason=REASON)
    second = OutreachService().propose(
        blood_group="O-", kind=OutreachCampaign.Kind.URGENT_ALERT, reason=REASON
    )  # drafted before the first is approved
    staff = make_user(role="staff")
    assert OutreachService(actor=staff).approve(first) == 1
    assert donor not in eligible_donors_for("O-", today=today)
    assert OutreachService(actor=staff).approve(second) == 0  # skipped at approval time too
    OutboundMessage.objects.update(created_at=timezone.now() - timedelta(days=8))
    assert donor in eligible_donors_for("O-", today=today)


def test_donor_can_share_and_forget_location(auth_client, make_donor):
    from django.urls import reverse
    from rest_framework.test import APIClient
    from rest_framework_simplejwt.tokens import RefreshToken

    donor = make_donor("A+")
    client = APIClient()
    client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(donor.user).access_token}")
    res = client.put(reverse("donor-location"), {"latitude": 30.04444, "longitude": 31.23571}, format="json")
    assert res.status_code == 200 and res.json() == {"latitude": "30.04", "longitude": "31.24"}
    assert client.put(reverse("donor-location"), {"latitude": 48.8, "longitude": 2.3}, format="json").status_code == 400
    assert client.delete(reverse("donor-location")).status_code == 204
    donor.refresh_from_db()
    assert donor.latitude is None
