"""FR-11 donation reminders and FR-59 admin-set donation intervals (by sex)."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.models import CentreSettings, donation_interval_days
from apps.donors.portal import eligibility
from apps.notifications.models import Notification, OutboundMessage
from apps.notifications.services import eligible_donors_for, remind_eligible_donors

pytestmark = pytest.mark.django_db


def test_intervals_by_sex_follow_the_admin_setting(make_donor):
    today = timezone.localdate()
    man = make_donor("O-", last_donation=today - timedelta(days=100))
    woman = make_donor("O-", last_donation=today - timedelta(days=100))
    woman.sex = "female"
    woman.save()
    assert donation_interval_days("male") == 90 and donation_interval_days("female") == 120
    picked = eligible_donors_for("O-", today=today)
    assert man in picked and woman not in picked
    assert eligibility(woman, today)["days_left"] == 20
    row = CentreSettings.load()
    row.interval_days_female = 98
    row.save()
    assert woman in eligible_donors_for("O-", today=today)


def test_reminder_once_per_eligible_date(make_donor):
    today = timezone.localdate()
    due = make_donor("A+", last_donation=today - timedelta(days=95))
    make_donor("A+", last_donation=today - timedelta(days=30))  # not yet
    make_donor("A+", last_donation=today - timedelta(days=95), consent=False)  # no consent
    assert remind_eligible_donors(today=today) == 1
    assert OutboundMessage.objects.filter(donor=due).count() == 1
    assert Notification.objects.filter(user=due.user, kind="donation_reminder").exists()
    assert remind_eligible_donors(today=today + timedelta(days=1)) == 0  # never twice


def test_reminders_can_be_switched_off(make_donor):
    make_donor("A+", last_donation=timezone.localdate() - timedelta(days=95))
    row = CentreSettings.load()
    row.reminders_enabled = False
    row.save()
    assert remind_eligible_donors() == 0


def test_admin_sets_the_intervals(auth_client):
    client, _ = auth_client(role="admin")
    res = client.patch(
        reverse("admin-settings"), {"interval_days_female": 112, "reminders_enabled": False}, format="json"
    )
    assert res.status_code == 200 and res.json()["interval_days_female"] == 112
    assert client.patch(reverse("admin-settings"), {"interval_days_male": 30}, format="json").status_code == 400


def test_monthly_report_as_excel(auth_client):
    from io import BytesIO

    from openpyxl import load_workbook

    client, _ = auth_client(role="admin")
    res = client.get(reverse("admin-report-monthly"), {"export": "xlsx"})
    assert res.status_code == 200 and res["Content-Disposition"].endswith('.xlsx"')
    ws = load_workbook(BytesIO(res.content)).active
    assert ws["A4"].value.startswith("Month") and ws.cell(row=ws.max_row, column=1).value.startswith("Total")
