"""Live agents: they wake up on events and on "Run now", and on a critical shortage they send
the donor alert themselves when the admin left autonomy on (within hard limits)."""

from __future__ import annotations

from decimal import Decimal
from pathlib import Path

import pytest
from django.conf import settings
from django.urls import reverse
from django.utils import timezone

from apps.ai_agents.live import auto_send, run_agents_now
from apps.ai_agents.models import AgentDecision, AgentRun, DemandForecast
from apps.core.models import CentreSettings
from apps.notifications.models import OutboundMessage, OutreachCampaign
from apps.notifications.services import OutreachService

pytestmark = pytest.mark.django_db


def _critical_a_plus(make_blood_unit, make_donor, donors: int = 1) -> None:
    for _ in range(5):
        make_blood_unit("A+")
    DemandForecast.objects.create(
        run_date=timezone.localdate(),
        blood_group="A+",
        next_7_days=Decimal("21"),
        next_30_days=Decimal("90"),
        model="prophet",
    )  # 5 units, 3 a day: under 2 days of cover -> critical
    for _ in range(donors):
        make_donor("A+")


def test_the_api_copy_of_the_agents_matches_ai_agents():
    ai = Path(settings.BASE_DIR).parent / "ai" / "agents"
    if not ai.exists():
        pytest.skip("ai/ folder not present")
    copy = Path(__file__).resolve().parents[1] / "cycle"
    for name in ("graph.py", "outreach.py", "report.py", "watch.py"):
        assert (ai / name).read_text() == (copy / name).read_text(), f"run: cp ai/agents/{name} {copy}/"


def test_critical_shortage_is_sent_automatically(make_blood_unit, make_donor):
    _critical_a_plus(make_blood_unit, make_donor)
    run = run_agents_now(trigger="manual", source=AgentRun.Source.MANUAL)
    decision = run.decisions.get(blood_group="A+", agent="donor_outreach")
    assert decision.action == AgentDecision.Action.AUTO_SENT
    assert decision.campaign.status == "approved" and decision.campaign.auto_sent
    assert OutboundMessage.objects.filter(campaign=decision.campaign).count() == 1


def test_autonomy_off_keeps_a_draft(make_blood_unit, make_donor):
    row = CentreSettings.load()
    row.agent_auto_send = False
    row.save()
    _critical_a_plus(make_blood_unit, make_donor)
    run = run_agents_now(trigger="manual", source=AgentRun.Source.MANUAL)
    decision = run.decisions.get(blood_group="A+", agent="donor_outreach")
    assert decision.action == AgentDecision.Action.PROPOSE_OUTREACH and decision.campaign.status == "draft"
    assert not OutboundMessage.objects.exists()


def test_auto_send_respects_the_donor_cap(make_donor):
    row = CentreSettings.load()
    row.agent_auto_max_donors = 2
    row.save()
    for _ in range(5):
        make_donor("O-")
    campaign = OutreachService().propose(blood_group="O-", reason=("r", "r"))
    assert campaign.recipients.count() == 5
    assert auto_send(campaign) == 2


def test_run_now_endpoint(auth_client, make_blood_unit, make_donor):
    _critical_a_plus(make_blood_unit, make_donor)
    client, _ = auth_client(role="staff")
    res = client.post(reverse("agent-run-now"))
    assert res.status_code == 201, res.json()
    body = res.json()
    assert body["source"] == "manual" and body["trigger"] == "manual"
    assert any(d["action"] == "auto_sent" and d["campaign_auto_sent"] for d in body["decisions"])
    assert client.post(reverse("agent-run-now")).status_code == 409  # not twice in 30 s


def test_run_now_is_team_only(auth_client):
    client, _ = auth_client(role="donor")
    assert client.post(reverse("agent-run-now")).status_code == 403


def test_issuing_units_wakes_the_agents(make_blood_unit, make_donor, django_capture_on_commit_callbacks):
    from apps.ai_agents.live import trigger_agents

    _critical_a_plus(make_blood_unit, make_donor)
    with django_capture_on_commit_callbacks(execute=True):
        trigger_agents("units_issued")
        trigger_agents("units_issued")  # a burst wakes them once
    run = AgentRun.objects.get()
    assert run.source == "event" and run.trigger == "units_issued"


def test_admin_controls_autonomy(auth_client):
    client, _ = auth_client(role="admin")
    res = client.patch(
        reverse("admin-settings"), {"agent_auto_send": False, "agent_auto_max_donors": 10}, format="json"
    )
    assert res.status_code == 200 and res.json()["agent_auto_send"] is False
    assert CentreSettings.load().agent_auto_max_donors == 10


def test_auto_sent_campaign_is_marked_for_staff(make_donor):
    make_donor("B-")
    campaign = OutreachService().propose(blood_group="B-", reason=("r", "r"))
    auto_send(campaign)
    campaign.refresh_from_db()
    assert campaign.auto_sent and campaign.proposed_by == "ai_agent"
    assert campaign.status == OutreachCampaign.Status.APPROVED


def test_confirmed_urgent_request_without_stock_alerts_donors_at_once(
    make_donor, make_user, django_capture_on_commit_callbacks
):
    from datetime import timedelta

    from apps.blood_requests.models import Hospital, UrgentRequest
    from apps.blood_requests.services import UrgentRequestService

    make_donor("O-")
    hospital = Hospital.objects.create(slug="h1", name_en="H1", name_ar="م1")
    request = UrgentRequest.objects.create(
        code="UR-2026-22222",
        hospital=hospital,
        ward="ICU",
        blood_group="O-",
        component="rbc",
        units=2,
        urgency="critical",
        needed_by=timezone.now() + timedelta(hours=3),
        patient_ref="P1",
        contact_name="Dr",
        contact_phone="01000000000",
        doctor_confirmed=True,
    )
    with django_capture_on_commit_callbacks(execute=True):
        UrgentRequestService(actor=make_user(role="staff")).verify(request)
    campaign = OutreachCampaign.objects.get(urgent_request=request)
    assert campaign.auto_sent and campaign.status == "approved"


def test_staff_can_read_the_autonomy_setting(auth_client):
    client, _ = auth_client(role="staff")
    assert client.get(reverse("agent-autonomy")).json() == {
        "agent_auto_send": True,
        "agent_auto_max_donors": 20,
        "agent_auto_min_level": "medium",
    }


def test_any_group_running_low_is_sent_automatically(make_donor):
    from apps.ai_agents.agents import AgentRunService

    make_donor("B+")
    decision = {
        "agent": "donor_outreach",
        "action": "propose_outreach",
        "level": "medium",
        "blood_group": "B+",
        "reason": {"en": "B+ low", "ar": "B+ منخفضة"},
        "data": {},
    }
    run = AgentRunService().record({"report": {"en": "x", "ar": "x"}, "decisions": [decision]})
    assert run.decisions.get().action == AgentDecision.Action.AUTO_SENT
    row = CentreSettings.load()
    row.agent_auto_min_level = "critical"
    row.save()
    make_donor("AB+")
    run = AgentRunService().record(
        {"report": {"en": "x", "ar": "x"}, "decisions": [{**decision, "blood_group": "AB+"}]}
    )
    assert run.decisions.get().action == AgentDecision.Action.PROPOSE_OUTREACH  # below the admin's level


def test_a_missing_component_makes_a_group_low():
    from apps.ai_agents.cycle import watch

    group = {
        "blood_group": "O+",
        "available": 200,
        "status": "ok",
        "forecast_7_days": 70,
        "used_last_30_days": 0,
        "expiring_7_days": 0,
        "units_requested_open": 0,
        "urgent_requests_open": 0,
        "components": {"whole": 190, "rbc": 10, "platelets": 0, "plasma": 0},
    }
    row = watch.assess(group, timezone.localdate())
    assert row["level"] == "high" and row["short_components"] == ["platelets", "plasma"]


def test_hourly_job_and_dashboard_wake(api_client, settings, auth_client, make_blood_unit, make_donor):
    settings.JOBS_TOKEN = "s3cret"
    _critical_a_plus(make_blood_unit, make_donor)
    res = api_client.post(reverse("jobs-agents-hourly"), HTTP_X_JOBS_TOKEN="s3cret")
    assert res.status_code == 201 and res.json()["auto_sent"] >= 1
    assert api_client.post(reverse("jobs-agents-hourly")).status_code in (401, 403)
    client, _ = auth_client(role="requester")
    assert client.post(reverse("agents-wake")).json()["ran"] is False  # ran a moment ago
    AgentRun.objects.update(created_at=timezone.now() - timezone.timedelta(minutes=20))
    assert client.post(reverse("agents-wake")).json()["ran"] is True
    donor, _ = auth_client(role="donor")
    assert donor.post(reverse("agents-wake")).status_code == 403
