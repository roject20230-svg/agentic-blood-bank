"""Donor messages say who, why and WHERE, and reach the inbox without opening the website."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.core import mail
from django.utils import timezone

from apps.donors.models import Donation
from apps.notifications.models import OutboundMessage
from apps.notifications.sending import MessageSender
from apps.notifications.services import OutreachService, remind_eligible_donors
from apps.places.models import Centre

pytestmark = pytest.mark.django_db


@pytest.fixture
def centres(db):
    Centre.objects.all().delete()
    common = {"governorate": "cairo", "latitude": 30, "longitude": 31}
    Centre.objects.create(name_en="Main centre", name_ar="المركز الرئيسي", address_ar="مدينة نصر", **common)
    Centre.objects.create(
        name_en="Giza branch", name_ar="فرع الجيزة", address_en="Tahrir St", address_ar="شارع التحرير",
        type="regional_centre", **common,
    )


def _donated(donor, place, days=100):
    Donation.objects.create(donor=donor, donated_on=timezone.localdate() - timedelta(days=days), place_label=place)


def _alert(group="O+"):
    OutreachService().approve(OutreachService().propose(blood_group=group, reason=("r", "r")))


def test_the_alert_names_the_branch_where_the_donor_last_donated(make_donor, centres):
    donor = make_donor("O+")
    _donated(donor, "المركز الرئيسي", days=300)
    _donated(donor, "فرع الجيزة", days=100)
    _alert()
    body = OutboundMessage.objects.get(donor=donor).body
    assert donor.user.first_name in body and "O+" in body
    assert "فرع الجيزة (شارع التحرير)، حيث تبرعت آخر مرة" in body


def test_same_branch_in_english_and_for_a_compatible_group(make_donor, centres):
    donor = make_donor("O-", language="en")
    _donated(donor, "فرع الجيزة")
    _alert("O+")
    body = OutboundMessage.objects.get(donor=donor).body
    assert "O- is needed now for O+ patients" in body
    assert "Giza branch (Tahrir St), where you last donated" in body


@pytest.mark.parametrize("place", [None, "Van stop at the mall"])
def test_others_are_sent_to_the_main_centre(make_donor, centres, place):
    donor = make_donor("O+")
    if place:
        _donated(donor, place)
    _alert()
    body = OutboundMessage.objects.get(donor=donor).body
    assert "المركز الرئيسي (مدينة نصر)" in body and "آخر مرة" not in body


def test_the_reminder_names_the_branch_too(make_donor, centres):
    donor = make_donor("A+")
    _donated(donor, "فرع الجيزة", days=95)
    remind_eligible_donors()
    assert "فرع الجيزة" in OutboundMessage.objects.get(donor=donor).body


def test_demo_site_emails_only_the_teams_addresses(make_donor, centres, settings):
    settings.DEMO_MODE = True
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.MESSAGE_TEST_EMAILS = ["team@gmail.com"]
    for email in ("Team@gmail.com", "stranger@gmail.com"):
        donor = make_donor("O+")
        donor.user.email = email
        donor.user.save()
    _alert()
    counts = MessageSender().run()
    assert (counts["sent"], counts["logged"]) == (1, 1)
    assert [m.to for m in mail.outbox] == [["Team@gmail.com"]]
    assert "دمك مطلوب" in mail.outbox[0].subject
