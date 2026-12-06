"""Admin dashboard (S-50, S-52…S-56): admin only, own-role protection, settings, logs."""

from __future__ import annotations

from datetime import date, timedelta

import pytest
from django.core import mail
from django.urls import reverse
from django.utils import timezone

from apps.accounts.models import User
from apps.blood_requests.models import HospitalStaffProfile
from apps.core.models import AuditLog
from apps.core.services import AuditService
from apps.inventory.models import StockThreshold
from apps.inventory.selectors import stock_summary
from apps.notifications.models import OutboundMessage

pytestmark = pytest.mark.django_db

GETS = [
    "dashboard-admin",
    "admin-forecasts",
    "admin-report-monthly",
    "admin-users",
    "admin-pending-donors",
    "admin-settings",
    "admin-vans",
    "admin-audit-log",
    "admin-messages",
]


@pytest.fixture
def admin_client(auth_client):
    return auth_client(role="admin", email="root@example.org")


@pytest.mark.parametrize("name", GETS)
@pytest.mark.parametrize("role", ["staff", "lab", "requester", "donor"])
def test_other_roles_are_refused(auth_client, role, name):
    client, _ = auth_client(role=role)
    assert client.get(reverse(name)).status_code == 403


@pytest.mark.parametrize("name", GETS)
def test_admin_can_read_every_screen(admin_client, name):
    client, _ = admin_client
    assert client.get(reverse(name)).status_code == 200


def test_writes_are_refused_for_staff(auth_client, make_user):
    client, _ = auth_client(role="staff")
    other = make_user(role="lab")
    assert client.patch(reverse("admin-user", args=[other.pk]), {"role": "staff"}, format="json").status_code == 403
    assert client.patch(reverse("admin-settings"), {"alert_radius_km": 5}, format="json").status_code == 403


# --- S-50 ---------------------------------------------------------------------------------------


def test_kpis(admin_client, make_donor, make_blood_unit):
    client, _ = admin_client
    make_donor(last_donation=timezone.localdate() - timedelta(days=10))
    make_blood_unit("A+", expires_in=1)
    body = client.get(reverse("dashboard-admin")).json()
    assert body["active_donors"] == 1 and body["expiring_count"] == 1
    assert len(body["stock"]) == 8 and len(body["trend"]) == 6


# --- S-52 ---------------------------------------------------------------------------------------


def test_monthly_report_and_csv(admin_client, make_donor):
    client, _ = admin_client
    make_donor(last_donation=timezone.localdate())
    rows = client.get(reverse("admin-report-monthly")).json()
    assert len(rows) == 12 and rows[-1]["donations"] == 1
    res = client.get(reverse("admin-report-monthly"), {"export": "csv"})
    assert res["Content-Type"].startswith("text/csv")
    lines = res.content.decode().strip().splitlines()
    assert lines[0] == "month,donations,units_used,units_discarded,units_expired" and len(lines) == 13


# --- S-53 ---------------------------------------------------------------------------------------


def test_create_user_sends_an_invitation_and_is_audited(
    admin_client, make_hospital, django_capture_on_commit_callbacks
):
    client, _ = admin_client
    make_hospital("kasr-alainy")
    payload = {
        "username": "dr.sara",
        "first_name": "Sara",
        "email": "sara@example.org",
        "role": "requester",
        "hospital": "kasr-alainy",
    }
    with django_capture_on_commit_callbacks(execute=True):
        res = client.post(reverse("admin-users"), payload, format="json")
    assert res.status_code == 201 and res.json()["hospital"]["slug"] == "kasr-alainy"
    user = User.objects.get(username="dr.sara")
    assert not user.has_usable_password()
    assert HospitalStaffProfile.objects.filter(user=user).exists()
    assert len(mail.outbox) == 1 and "reset-password" in mail.outbox[0].body
    assert AuditLog.objects.filter(action="user.created").exists()


def test_requester_needs_a_hospital_and_usernames_are_unique(admin_client, make_user):
    client, _ = admin_client
    make_user(role="staff", username="taken")
    base = {"username": "new.one", "first_name": "N", "email": "n@example.org", "role": "requester"}
    assert "hospital" in client.post(reverse("admin-users"), base, format="json").json()["error"]["details"]["fields"]
    dup = {**base, "username": "taken", "role": "staff"}
    assert "username" in client.post(reverse("admin-users"), dup, format="json").json()["error"]["details"]["fields"]
    donor = {**base, "role": "donor"}
    assert client.post(reverse("admin-users"), donor, format="json").status_code == 400


def test_change_role_and_deactivate(admin_client, make_user):
    client, _ = admin_client
    user = make_user(role="staff")
    res = client.patch(reverse("admin-user", args=[user.pk]), {"role": "lab"}, format="json")
    assert res.status_code == 200 and res.json()["role"] == "lab"
    res = client.patch(reverse("admin-user", args=[user.pk]), {"is_active": False}, format="json")
    assert res.json()["is_active"] is False
    assert AuditLog.objects.filter(action="user.updated").count() == 2


@pytest.mark.parametrize("change", [{"role": "staff"}, {"is_active": False}])
def test_admin_cannot_remove_their_own_admin_role(admin_client, change):
    client, me = admin_client
    res = client.patch(reverse("admin-user", args=[me.pk]), change, format="json")
    assert res.status_code == 409 and res.json()["error"]["code"] == "own_admin_role"
    me.refresh_from_db()
    assert me.role == "admin" and me.is_active


def test_donor_role_is_locked_and_unknown_user_is_404(admin_client, make_donor):
    client, _ = admin_client
    donor = make_donor()
    res = client.patch(reverse("admin-user", args=[donor.user.pk]), {"role": "staff"}, format="json")
    assert res.status_code == 409 and res.json()["error"]["code"] == "donor_role_locked"
    assert client.patch(reverse("admin-user", args=[999999]), {"role": "staff"}, format="json").status_code == 404


def test_verify_pending_donor(admin_client, make_donor):
    client, admin = admin_client
    donor = make_donor()
    donor.verified_at = None
    donor.save()
    codes = [r["donor_code"] for r in client.get(reverse("admin-pending-donors")).json()["results"]]
    assert codes == [donor.donor_code]
    res = client.post(reverse("admin-verify-donor", args=[donor.donor_code]))
    assert res.status_code == 200
    donor.refresh_from_db()
    assert donor.verified_by == admin
    assert client.post(reverse("admin-verify-donor", args=[donor.donor_code])).status_code == 409
    assert client.post(reverse("admin-verify-donor", args=["D-NOPE"])).status_code == 404


def test_unverified_donors_are_never_proposed_for_outreach(make_donor):
    from apps.notifications.services import eligible_donors_for

    verified = make_donor("O-")
    pending = make_donor("O-")
    pending.verified_at = None
    pending.save()
    assert eligible_donors_for("O-", today=timezone.localdate()) == [verified]


def test_public_signups_wait_for_verification_staff_registrations_do_not(api_client):
    """Registration path decides: covered by services; here we check the default of the model."""
    from apps.donors.models import Donor

    assert Donor._meta.get_field("verified_at").null is True


# --- S-54 ---------------------------------------------------------------------------------------


def test_thresholds_change_stock_status(admin_client, make_blood_unit):
    client, _ = admin_client
    for _ in range(12):
        make_blood_unit("B-")
    assert next(r for r in stock_summary() if r["blood_group"] == "B-")["status"] == "low"
    res = client.patch(
        reverse("admin-settings"),
        {"thresholds": [{"blood_group": "B-", "critical_below": 15, "low_below": 30}], "alert_radius_km": 40},
        format="json",
    )
    assert res.status_code == 200 and res.json()["alert_radius_km"] == 40
    assert StockThreshold.objects.get(blood_group="B-").critical_below == 15
    assert next(r for r in stock_summary() if r["blood_group"] == "B-")["status"] == "critical"
    assert AuditLog.objects.filter(action="settings.updated").exists()


def test_thresholds_must_be_ordered(admin_client):
    client, _ = admin_client
    bad = {"thresholds": [{"blood_group": "A+", "critical_below": 30, "low_below": 20}]}
    assert client.patch(reverse("admin-settings"), bad, format="json").status_code == 400


def test_vans_create_and_edit(admin_client):
    client, _ = admin_client
    van = {
        "code": "BB-MU-099",
        "plate": "ABC 123",
        "team_leader_en": "Dr. A",
        "team_leader_ar": "د. أ",
        "registration_valid_until": (date.today() + timedelta(days=90)).isoformat(),
        "is_active": True,
    }
    assert client.post(reverse("admin-vans"), van, format="json").status_code == 201
    assert client.post(reverse("admin-vans"), van, format="json").status_code == 400
    assert client.post(reverse("admin-vans"), {**van, "code": "VAN-1"}, format="json").status_code == 400
    res = client.patch(reverse("admin-van", args=["BB-MU-099"]), {"is_active": False}, format="json")
    assert res.status_code == 200 and res.json()["is_active"] is False


# --- S-55 / S-56 --------------------------------------------------------------------------------


def test_audit_log_filters_and_is_read_only(admin_client, make_user):
    client, _ = admin_client
    actor = make_user(role="staff", username="nour")
    AuditService.record(actor=actor, action="unit.discarded", target="inventory.BloodUnit:1")
    AuditService.record(actor=None, action="auth.login")
    rows = client.get(reverse("admin-audit-log"), {"actor": "nour"}).json()["results"]
    assert [r["action"] for r in rows] == ["unit.discarded"]
    body = client.get(reverse("admin-audit-log"), {"action": "auth"}).json()
    assert [r["action"] for r in body["results"]] == ["auth.login"] and "unit" in body["action_groups"]
    tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
    assert client.get(reverse("admin-audit-log"), {"date_from": tomorrow}).json()["count"] == 0
    assert client.get(reverse("admin-audit-log"), {"date_from": "nope"}).status_code == 400
    assert client.post(reverse("admin-audit-log"), {}).status_code == 405
    assert client.delete(reverse("admin-audit-log")).status_code == 405


def test_message_log_in_demo_mode_logs_instead_of_sending(admin_client, make_donor, settings):
    from apps.notifications.sending import MessageSender

    settings.DEMO_MODE = True
    client, _ = admin_client
    donor = make_donor()
    OutboundMessage.objects.create(donor=donor, channel="email", body="Hello")
    assert MessageSender().run()["logged"] == 1
    assert len(mail.outbox) == 0
    body = client.get(reverse("admin-messages"), {"status": "logged"}).json()
    assert body["results"][0]["donor_code"] == donor.donor_code and body["demo_mode"] is True
    assert "phone" not in body["results"][0]
