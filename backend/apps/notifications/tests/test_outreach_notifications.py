"""Outreach proposals need human approval (FR-34); in-app notifications belong to their user only."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.models import AuditLog
from apps.notifications.models import Notification, OutboundMessage, OutreachCampaign
from apps.notifications.services import NotificationService, OutreachService, eligible_donors_for

pytestmark = pytest.mark.django_db
REASON = ("O- is critical", "مخزون O- حرج")


def test_only_consenting_compatible_rested_donors_are_proposed(make_donor):
    today = timezone.localdate()
    ok = make_donor("O-", last_donation=today - timedelta(days=120))
    never = make_donor("O-")
    make_donor("O-", consent=False)
    make_donor("O-", last_donation=today - timedelta(days=30))
    make_donor("O+")  # O+ cannot help O- patients
    assert set(eligible_donors_for("O-", today=today)) == {ok, never}


def test_propose_creates_a_draft_and_never_sends(make_donor, make_user):
    make_user(role="staff")
    make_donor("O-")
    campaign = OutreachService().propose(blood_group="O-", reason=REASON)
    assert campaign.status == "draft" and campaign.recipients.count() == 1
    assert not OutboundMessage.objects.exists()
    assert Notification.objects.filter(kind="outreach_pending").exists()
    assert OutreachService().propose(blood_group="O-", reason=REASON) == campaign  # no duplicate draft


def test_approve_queues_messages_in_each_donors_language(make_donor, make_user):
    staff = make_user(role="staff")
    make_donor("O-", language="ar")
    make_donor("O-", language="en", channel="email")
    campaign = OutreachService().propose(blood_group="O-", reason=REASON)
    assert OutreachService(actor=staff).approve(campaign) == 2
    bodies = {m.channel: m.body for m in OutboundMessage.objects.all()}
    assert "O- مطلوبة الآن" in bodies["whatsapp"] and "your blood group O- is needed now" in bodies["email"]
    assert all("/dashboard/donor/preferences" in b for b in bodies.values())  # how to stop them
    assert AuditLog.objects.filter(action="outreach.approved", actor=staff).exists()
    with pytest.raises(Conflict):
        OutreachService(actor=staff).reject(campaign, reason="too late")


def test_reject_needs_a_reason(make_donor):
    campaign = OutreachService().propose(blood_group="O-", reason=REASON)
    with pytest.raises(ValidationFailed):
        OutreachService().reject(campaign, reason=" ")
    assert OutreachService().reject(campaign, reason="Stock arrived").status == "rejected"


def test_outreach_endpoints(auth_client, make_donor):
    make_donor("B-")
    client, _ = auth_client(role="staff")
    created = client.post(reverse("outreach"), {"blood_group": "B-"}, format="json").json()
    assert created["status"] == "draft" and created["recipient_count"] == 1
    detail = client.get(reverse("outreach-detail", args=[created["id"]])).json()
    assert detail["recipients"][0]["blood_group"] == "B-" and "phone" not in detail["recipients"][0]
    assert client.post(reverse("outreach-approve", args=[created["id"]]), {}, format="json").json() == {"queued": 1}
    assert OutreachCampaign.objects.get().status == "approved"


def test_notifications_are_private_and_can_be_marked_read(auth_client, make_user):
    client, me = auth_client(role="staff")
    other = make_user(role="staff")
    NotificationService.notify_users([me, other], kind="system", title=("Hello", "مرحبًا"))
    assert client.get(reverse("notifications-unread")).json() == {"count": 1}
    rows = client.get(reverse("notifications")).json()["results"]
    assert len(rows) == 1 and rows[0]["title"] == {"en": "Hello", "ar": "مرحبًا"}
    assert client.post(reverse("notifications-read"), {}, format="json").json() == {"updated": 1}
    assert client.get(reverse("notifications-unread")).json() == {"count": 0}
    assert Notification.objects.filter(user=other, read_at__isnull=True).count() == 1


def test_outreach_is_staff_only(auth_client):
    client, _ = auth_client(role="donor")
    assert client.get(reverse("outreach")).status_code == 403
