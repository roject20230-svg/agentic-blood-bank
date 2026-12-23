"""S-62 live demo: the group really drops, the real agents act, and everything is put back."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.ai_agents.models import DemandForecast, DemoShow
from apps.core.models import CentreSettings
from apps.donors.models import Donor
from apps.inventory.models import BloodUnit
from apps.notifications.models import OutboundMessage, OutreachCampaign

pytestmark = pytest.mark.django_db
URL = "demo-show"


@pytest.fixture
def stocked(settings, make_blood_unit, make_donor):
    settings.DEMO_MODE = True
    for _ in range(15):
        make_blood_unit("O+")
    make_donor("O+")
    DemandForecast.objects.create(
        run_date=timezone.localdate(), blood_group="O+", next_7_days=21, next_30_days=90, model="prophet"
    )  # 3 a day: 2 bags left is under one day of cover


def _available(group="O+"):
    return BloodUnit.objects.filter(blood_group=group, status="available").count()


def _start(client, group="O+"):
    return client.post(reverse(URL), {"blood_group": group}, format="json")


@pytest.mark.parametrize("role", ["staff", "lab", "requester", "donor"])
def test_admins_only(auth_client, stocked, role):
    client, _ = auth_client(role=role)
    assert client.get(reverse(URL)).status_code == 403
    assert _start(client).status_code == 403
    assert _available() == 15


def test_refused_outside_demo_mode(auth_client, stocked, settings):
    settings.DEMO_MODE = False
    client, _ = auth_client(role="admin")
    assert client.get(reverse(URL)).json()["enabled"] is False
    assert _start(client).json()["error"]["code"] == "demo_mode_off"
    assert _available() == 15


def test_the_agents_notice_act_and_everything_is_restored(auth_client, stocked):
    client, _ = auth_client(role="admin")
    groups = client.get(reverse(URL)).json()["groups"]
    assert groups[0]["blood_group"] == "O+" and groups[0]["ready"]

    res = _start(client)
    assert res.status_code == 201, res.json()
    show = res.json()["show"]
    assert (show["stock_before"], show["stock_after"]) == (15, 2) and _available() == 2
    assert show["decision"]["action"] == "auto_sent"
    assert show["messages"] == 1 and "O+" in show["message_text"]["ar"]
    assert _start(client).json()["error"]["code"] == "demo_running"

    done = client.delete(reverse(URL)).json()
    assert done["show"] is None and _available() == 15
    assert not OutreachCampaign.objects.filter(blood_group="O+").exists()
    assert not OutboundMessage.objects.exists()
    assert done["groups"][0]["ready"]  # it can be shown again at once
    assert _start(client).status_code == 201


def test_one_show_at_a_time(auth_client, stocked, make_blood_unit):
    for _ in range(12):
        make_blood_unit("A+")
    client, _ = auth_client(role="admin")
    _start(client)
    assert _start(client, "A+").json()["error"]["code"] == "demo_running"
    assert _available("A+") == 12


def test_a_forgotten_show_ends_by_itself(auth_client, stocked):
    client, _ = auth_client(role="admin")
    _start(client)
    DemoShow.objects.update(started_at=timezone.now() - timedelta(minutes=31))
    assert client.get(reverse(URL)).json()["show"] is None
    assert _available() == 15


def test_stock_returns_when_the_agents_fail(auth_client, stocked, monkeypatch):
    from apps.ai_agents import demo_show

    def boom(**kwargs):
        raise RuntimeError("agents down")

    monkeypatch.setattr(demo_show, "run_agents_now", boom)
    with pytest.raises(RuntimeError):
        demo_show.DemoShowService().start("O+")
    assert _available() == 15 and not DemoShow.objects.filter(ended_at__isnull=True).exists()


def test_a_unit_that_expired_meanwhile_is_not_put_back_as_available(auth_client, stocked):
    client, _ = auth_client(role="admin")
    _start(client)
    held = BloodUnit.objects.filter(status="held").first()
    today = timezone.localdate()
    BloodUnit.objects.filter(pk=held.pk).update(
        collected_on=today - timedelta(days=9), expires_on=today - timedelta(days=1)
    )
    client.delete(reverse(URL))
    held.refresh_from_db()
    assert held.status == "expired" and _available() == 14


def test_a_group_contacted_this_week_can_still_be_shown(auth_client, stocked, make_donor):
    """The hourly agents alert many groups; the demo must work anyway, and keep the real alert."""
    real = OutreachCampaign.objects.create(
        kind="shortage", blood_group="O+", status="approved", decided_at=timezone.now(), proposed_by="ai_agent",
        reason_en="r", reason_ar="r", message_en="m", message_ar="m",
    )
    client, _ = auth_client(role="admin")
    assert _start(client).json()["show"]["decision"]["action"] == "auto_sent"
    client.delete(reverse(URL))
    assert list(OutreachCampaign.objects.filter(blood_group="O+")) == [real]


def test_a_waiting_draft_is_never_touched(auth_client, stocked):
    OutreachCampaign.objects.create(
        kind="shortage", blood_group="O+", reason_en="r", reason_ar="r", message_en="m", message_ar="m"
    )
    client, _ = auth_client(role="admin")
    assert _start(client).json()["error"]["code"] == "demo_group_not_ready"
    assert _available() == 15


def test_it_works_when_every_donor_was_messaged_this_week(auth_client, stocked, make_donor, settings):
    """What happened on the live site: the hourly agents had used up all donors, every group was grey."""
    from django.core import mail

    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    settings.MESSAGE_TEST_EMAILS = ["team@gmail.com"]
    CentreSettings.objects.update_or_create(id=1, defaults={"agent_auto_max_donors": 1})
    member = make_donor("O+")
    member.user.email = "team@gmail.com"
    member.user.save()
    real = OutreachCampaign.objects.create(
        kind="shortage", blood_group="A+", status="approved", decided_at=timezone.now(),
        reason_en="r", reason_ar="r", message_en="m", message_ar="m",
    )
    for donor in Donor.objects.all():
        OutboundMessage.objects.create(donor=donor, campaign=real, channel="whatsapp", body="x", status="logged")

    client, _ = auth_client(role="admin")
    assert client.get(reverse(URL)).json()["groups"][0]["ready"]
    show = _start(client).json()["show"]
    assert show["decision"]["action"] == "auto_sent" and show["messages"] == 1
    assert [m.to for m in mail.outbox] == [["team@gmail.com"]]  # the team's address comes first
    client.delete(reverse(URL))
    assert OutboundMessage.objects.filter(campaign=real).count() == 2  # the real messages stay
    assert OutboundMessage.objects.count() == 2
