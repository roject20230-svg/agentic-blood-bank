"""Daily AI agents (FR-33, FR-34, FR-35, FR-60): context, decisions, safety caps and the decision log."""

from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace

import pytest
from django.core.management import call_command
from django.urls import reverse
from django.utils import timezone

from apps.ai_agents.agents import MAX_PROPOSALS_PER_RUN, AgentRunService, build_context
from apps.ai_agents.models import AgentDecision, AgentRun, DemandForecast
from apps.ai_agents.runner import load_graph
from apps.notifications.models import Notification, OutreachCampaign

pytestmark = pytest.mark.django_db
graph = load_graph()
needs_ai = pytest.mark.skipif(graph is None, reason="ai/ folder not present")


def _forecast(group: str, per_day: float) -> None:
    DemandForecast.objects.create(
        run_date=timezone.localdate(),
        blood_group=group,
        next_7_days=Decimal(str(per_day * 7)),
        next_30_days=Decimal(str(per_day * 30)),
        model="prophet",
    )


def _decision(group: str, action: str = "propose_outreach") -> dict:
    return {
        "agent": "donor_outreach",
        "action": action,
        "level": "high",
        "blood_group": group,
        "reason": {"en": f"{group} lasts 3 days", "ar": f"{group} يكفي ٣ أيام"},
    }


def test_context_has_counts_only_and_all_groups(make_blood_unit, make_donor):
    for _ in range(3):
        make_blood_unit("A+", expires_in=2)
    make_donor("A+")
    _forecast("A+", 10)
    context = build_context(timezone.localdate())
    assert len(context["groups"]) == 8
    a_pos = next(g for g in context["groups"] if g["blood_group"] == "A+")
    assert a_pos["available"] == 3
    assert a_pos["expiring_3_days"] == 3
    assert a_pos["forecast_7_days"] == 70.0
    assert a_pos["donors_available"] >= 1
    # Nothing personal leaves the API: no names, codes or phone numbers.
    text = str(context)
    assert "Donor1" not in text and "D-1" not in text


def test_context_and_run_endpoints_need_the_jobs_token(api_client, settings):
    settings.JOBS_TOKEN = "s3cret"
    assert api_client.get(reverse("jobs-agent-context")).status_code in (401, 403)
    res = api_client.post(reverse("jobs-agent-run"), {}, format="json", HTTP_X_JOBS_TOKEN="bad")
    assert res.status_code in (401, 403)
    ok = api_client.get(reverse("jobs-agent-context"), HTTP_X_JOBS_TOKEN="s3cret")
    assert ok.status_code == 200 and len(ok.json()["groups"]) == 8


def test_agent_run_creates_drafts_only_and_logs_every_decision(api_client, settings, make_donor):
    from apps.core.models import CentreSettings

    row = CentreSettings.load()
    row.agent_auto_send = False  # autonomy off: drafts only, a human approves (FR-34)
    row.save()
    settings.JOBS_TOKEN = "s3cret"
    make_donor("A+")
    payload = {
        "llm": {"provider": "groq", "model": "test"},
        "report": {"en": "A+ is at risk.", "ar": "فصيلة A+ معرضة للنقص."},
        "facts": {"total_available": 10},
        "decisions": [_decision("A+"), _decision("O+", "note")],
    }
    res = api_client.post(reverse("jobs-agent-run"), payload, format="json", HTTP_X_JOBS_TOKEN="s3cret")
    assert res.status_code == 201
    run = AgentRun.objects.get()
    assert run.llm_provider == "groq" and run.report_ar.startswith("فصيلة")
    assert run.decisions.count() == 2
    campaign = OutreachCampaign.objects.get(blood_group="A+")
    assert campaign.status == "draft"  # a human approves it (FR-34)
    assert campaign.proposed_by == "ai_agent"
    assert campaign.recipients.count() == 1
    assert run.decisions.get(blood_group="A+").campaign == campaign


def test_agent_takes_over_an_open_rules_draft_instead_of_duplicating():
    from apps.notifications.services import OutreachService

    draft = OutreachService().propose(blood_group="O-", reason=("rule", "قاعدة"))
    AgentRunService().record({"report": {"en": "x", "ar": "x"}, "decisions": [_decision("O-")]})
    draft.refresh_from_db()
    assert OutreachCampaign.objects.filter(blood_group="O-").count() == 1
    assert draft.proposed_by == "ai_agent" and draft.reason_en == "O- lasts 3 days"


def test_safety_caps_unknown_actions_and_cooldown(make_user):
    from apps.notifications.services import OutreachService

    staff = make_user(role="staff")
    recent = OutreachService(actor=staff).propose(blood_group="B+", reason=("x", "x"))
    OutreachService(actor=staff).approve(recent)
    groups = ["A+", "A-", "B-", "AB+", "AB-", "O+"]
    decisions = [_decision(g) for g in groups] + [
        _decision("B+"),  # contacted today: cooldown, logged as a note
        {**_decision("O-"), "action": "send_whatsapp_now"},  # not an allowed action: a note
    ]
    run = AgentRunService().record({"report": {"en": "x", "ar": "x"}, "decisions": decisions})
    assert OutreachCampaign.objects.filter(proposed_by="ai_agent").count() == min(len(groups), MAX_PROPOSALS_PER_RUN)
    assert run.decisions.get(blood_group="B+").action == "note"
    assert run.decisions.get(blood_group="O-").action == "note"
    assert OutreachCampaign.objects.filter(blood_group="B+").count() == 1


def test_notify_staff_creates_in_app_notices(make_user):
    make_user(role="staff")
    AgentRunService().record({"report": {"en": "x", "ar": "x"}, "decisions": [_decision("AB-", "notify_staff")]})
    assert Notification.objects.filter(kind="system", title_en__startswith="AI agent").count() == 1


def test_staff_and_admin_read_the_decision_log(auth_client):
    AgentRunService().record({"report": {"en": "Brief", "ar": "ملخص"}, "decisions": [_decision("A+", "note")]})
    client, _ = auth_client(role="staff")
    body = client.get(reverse("agent-runs")).json()
    assert body[0]["report"] == {"en": "Brief", "ar": "ملخص"}
    assert body[0]["decisions"][0]["reason"]["ar"].startswith("A+")
    donor_client, _ = auth_client(role="donor")
    assert donor_client.get(reverse("agent-runs")).status_code == 403


@needs_ai
def test_watch_uses_days_of_cover_not_only_thresholds():
    today = timezone.localdate()

    def group(name, available, per_day, status="ok", **extra):
        return {
            "blood_group": name,
            "available": available,
            "status": status,
            "forecast_7_days": per_day * 7,
            "used_last_30_days": 0,
            "expiring_7_days": 0,
            "units_requested_open": 0,
            "urgent_requests_open": 0,
            "days_since_last_outreach": None,
            "donors_available": 10,
            **extra,
        }

    context = {
        "today": today.isoformat(),
        "groups": [
            group("A+", 45, 12),  # "ok" by threshold, but under 4 days of cover
            group("AB-", 21, 0.4, status="low", expiring_7_days=6),  # "low", but ~50 days of cover
            group("O+", 200, 15),  # plenty
        ],
    }
    payload = graph.run_cycle(context)
    by_group = {d["blood_group"]: d for d in payload["decisions"] if d["agent"] == "donor_outreach"}
    assert by_group["A+"]["action"] == "propose_outreach"
    # AB- is under its own "low" threshold: still running low, so donors are asked (level medium).
    assert by_group["AB-"]["level"] == "medium" and by_group["AB-"]["action"] == "propose_outreach"
    assert "O+" not in by_group  # plenty: nothing to do
    waste = [d for d in payload["decisions"] if d["action"] == "notify_staff"]
    assert [d["blood_group"] for d in waste] == ["AB-"]
    assert payload["llm"]["provider"] == "template"
    assert "A+" in payload["report"]["en"] and "A+" in payload["report"]["ar"]
    expected = (today + timedelta(days=3)).isoformat()
    assert by_group["A+"]["data"]["shortage_on"] == expected


@needs_ai
def test_report_uses_the_llm_when_it_answers_and_the_template_when_not():
    context = {"today": timezone.localdate().isoformat(), "groups": []}
    answer = SimpleNamespace(provider="groq", model="m")
    good = graph.run_cycle(context, lambda system, user: ({"en": "Hello", "ar": "مرحبا"}, answer))
    assert good["report"] == {"en": "Hello", "ar": "مرحبا"} and good["llm"]["provider"] == "groq"
    broken = graph.run_cycle(context, lambda system, user: ({"en": ""}, answer))
    assert broken["llm"]["provider"] == "template"
    offline = graph.run_cycle(context, lambda system, user: None)
    assert offline["report"]["en"].startswith("No blood group is at risk")


@needs_ai
def test_run_agents_command_end_to_end(make_blood_unit, make_donor):
    for _ in range(5):
        make_blood_unit("A+")
    _forecast("A+", 3)  # 5 units / 3 a day: under 2 days of cover
    make_donor("A+")
    from apps.core.models import CentreSettings

    row = CentreSettings.load()
    row.agent_auto_send = False  # autonomy off: the agent only proposes (FR-34)
    row.save()
    call_command("run_agents", "--no-llm", verbosity=0)
    run = AgentRun.objects.get()
    assert run.source == "local"
    decision = run.decisions.get(blood_group="A+", agent="donor_outreach")
    assert decision.action == AgentDecision.Action.PROPOSE_OUTREACH
    assert decision.campaign.status == "draft"


@needs_ai
def test_github_actions_runner_loads_the_llm_client_without_django():
    from ai.agents import run

    module = run.load_llm()
    assert callable(module.complete_json) and module.provider_order()


def test_api_writes_the_briefing_when_the_agents_had_no_llm(monkeypatch):
    from apps.ai_agents import llm

    answer = llm.LlmAnswer('{"en": "Brief by Gemini", "ar": "ملخص"}', "gemini", "flash")
    monkeypatch.setattr(llm, "complete", lambda *a, **k: answer)
    payload = {"llm": {"provider": "template"}, "report": {"en": "t", "ar": "t"}, "facts": {"x": 1}, "decisions": []}
    run = AgentRunService().record(payload)
    assert run.llm_provider == "gemini" and run.report_en == "Brief by Gemini"


def test_template_briefing_is_kept_when_the_api_has_no_llm(monkeypatch):
    from apps.ai_agents import llm

    monkeypatch.setattr(llm, "complete", lambda *a, **k: None)
    payload = {"llm": {"provider": "template"}, "report": {"en": "t", "ar": "ت"}, "facts": {"x": 1}, "decisions": []}
    run = AgentRunService().record(payload)
    assert run.llm_provider == "template" and run.report_ar == "ت"
