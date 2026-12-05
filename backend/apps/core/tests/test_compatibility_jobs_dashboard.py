"""Compatibility rules, daily jobs and the staff "today" endpoint."""

from __future__ import annotations

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.compatibility import compatible_donor_groups, donor_groups_for_shortage
from apps.core.jobs import run_daily
from apps.inventory.models import BloodUnit
from apps.notifications.models import Notification, OutreachCampaign


@pytest.mark.parametrize(
    ("recipient", "component", "expected"),
    [
        ("O-", "rbc", ("O-",)),
        ("A+", "rbc", ("A+", "A-", "O+", "O-")),
        ("AB+", "rbc", ("AB+", "O-", "O+", "A-", "A+", "B-", "B+", "AB-")),
        ("O+", "plasma", ("O+", "O-", "A-", "A+", "B-", "B+", "AB-", "AB+")),
        ("AB-", "plasma", ("AB-", "AB+")),
        ("B+", "plasma", ("B+", "B-", "AB-", "AB+")),
    ],
)
def test_compatible_donor_groups_exact_match_first(recipient, component, expected):
    assert compatible_donor_groups(recipient, component) == expected


def test_shortage_targets_only_donors_who_can_help():
    assert donor_groups_for_shortage("O-") == ("O-",)
    assert "AB+" not in donor_groups_for_shortage("A+")


@pytest.mark.django_db
def test_daily_jobs_expire_warn_and_propose(make_blood_unit, make_user, make_donor):
    make_user(role="staff")
    make_donor("O-")
    expired = make_blood_unit("O+", expires_in=-1)
    make_blood_unit("O+", expires_in=2)  # expiring soon
    report = run_daily()

    expired.refresh_from_db()
    assert expired.status == BloodUnit.Status.EXPIRED
    assert report["expire_units"].startswith("1 ")
    assert Notification.objects.filter(kind="expiring_units").exists()
    # every group is critical in this tiny stock -> one draft per group, never sent automatically
    assert OutreachCampaign.objects.filter(status="draft").count() == 8
    run_daily()
    assert OutreachCampaign.objects.filter(status="draft").count() == 8  # no duplicate drafts


@pytest.mark.django_db
def test_staff_today(auth_client, make_blood_unit):
    make_blood_unit(expires_in=1)
    client, _ = auth_client(role="staff")
    body = client.get(reverse("dashboard-staff")).json()
    assert body["units_available"] == 1 and body["units_expiring_3d"] == 1
    donor_client, _ = auth_client(role="donor")
    assert donor_client.get(reverse("dashboard-staff")).status_code == 403


@pytest.mark.django_db
def test_expiring_window_excludes_already_expired(make_blood_unit):
    from apps.inventory.selectors import expiring_units

    make_blood_unit(expires_in=-1)
    soon = make_blood_unit(expires_in=3)
    make_blood_unit(expires_in=4)
    assert list(expiring_units(today=timezone.localdate())) == [soon]
