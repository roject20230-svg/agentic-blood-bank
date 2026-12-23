"""Backend side of the daily AI agents (FR-33, FR-34, FR-35, FR-60).

The agents themselves live in ai/agents/ (LangGraph coordinator, run in GitHub Actions
after the Prophet forecast). This module gives them their two tools:

* `build_context()`  — what the agents may SEE: aggregate counts per blood group only
                       (stock, forecast, expiring units, open requests, donor pool size).
                       No names, phones or national IDs, so it is safe to send to a free LLM.
* `AgentRunService`  — what the agents may DO: store the run (decision log, FR-60) and carry
                       out an allowed action. Proposals are DRAFTS that a human approves, except
                       a CRITICAL shortage when the admin turned autonomy on (live.auto_send):
                       then the agent sends it itself, within hard limits.

Why the split: the agent decides, the backend checks and acts. A bug or a strange LLM answer
in the agent can never send a message or touch a unit directly.
"""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from django.db import transaction
from django.db.models import Count, Sum
from django.utils import timezone

from apps.accounts.models import User
from apps.core.reference import BloodGroup
from apps.core.services import BaseService
from apps.inventory.models import BloodUnit
from apps.inventory.selectors import stock_summary
from apps.inventory.thresholds import thresholds
from apps.notifications.models import OutreachCampaign
from apps.notifications.services import NotificationService, OutreachService, eligible_donors_for

from . import llm
from .forecasting import latest_forecasts, recent_demand
from .models import AgentDecision, AgentRun

#: Safety caps per run, whatever the agent asks for.
MAX_PROPOSALS_PER_RUN = 8  # one per blood group
MAX_NOTICES_PER_RUN = 3
#: Do not propose a new campaign for a group contacted this recently (donor fatigue).
OUTREACH_COOLDOWN_DAYS = 3


class AuditAction:
    AGENT_RUN = "agent.run"


#: Same instructions as ai/agents/report.py. Used when the agents ran without an LLM key
#: (GitHub Actions) but the API has one (Vercel env var): the API then writes the briefing.
BRIEFING_SYSTEM = (
    "You are the reporting assistant of a hospital blood bank in Egypt. "
    "Write a short daily briefing for the blood bank staff from the JSON facts you receive. "
    "Use ONLY the numbers in the facts; never invent numbers, names or medical advice. "
    "Mention the groups at risk first, then wasted/expiring units, then one practical tip. "
    'Return a JSON object with two keys: "en" (English, at most 90 words) and '
    '"ar" (Modern Standard Arabic, at most 90 words). Plain text inside, no markdown.'
)


def write_briefing(facts: dict[str, Any]) -> tuple[dict[str, str], llm.LlmAnswer] | None:
    """The LLM briefing from aggregate facts, or None when no LLM answers."""
    import json

    result = llm.complete_json(BRIEFING_SYSTEM, json.dumps(facts, ensure_ascii=False))
    if result is None:
        return None
    data, answer = result
    en, ar = str(data.get("en") or "").strip(), str(data.get("ar") or "").strip()
    return ({"en": en, "ar": ar}, answer) if en and ar else None


def build_context(today: date) -> dict[str, Any]:
    """Everything the agents look at, in one JSON-friendly dict (GET /api/jobs/agent-context/)."""
    levels = thresholds()
    forecasts = {f.blood_group: f for f in latest_forecasts()}
    usable = BloodUnit.objects.filter(status=BloodUnit.Status.AVAILABLE)
    expiring_3 = dict(
        usable.filter(expires_on__lte=today + timedelta(days=3)).values_list("blood_group").annotate(n=Count("pk"))
    )
    expiring_7 = dict(
        usable.filter(expires_on__lte=today + timedelta(days=7)).values_list("blood_group").annotate(n=Count("pk"))
    )
    from apps.blood_requests.models import HospitalRequest, UrgentRequest

    requested = dict(
        HospitalRequest.objects.filter(status__in=HospitalRequest.OPEN)
        .values_list("blood_group")
        .annotate(n=Sum("units"))
    )
    urgent_open = dict(
        UrgentRequest.objects.filter(rejected=False)
        .exclude(stage=UrgentRequest.Stage.DELIVERED)
        .values_list("blood_group")
        .annotate(n=Count("pk"))
    )
    drafts = set(
        OutreachCampaign.objects.filter(
            kind=OutreachCampaign.Kind.SHORTAGE, status=OutreachCampaign.Status.DRAFT
        ).values_list("blood_group", flat=True)
    )
    since = timezone.now() - timedelta(days=14)
    last_contact: dict[str, int] = {}
    for group, decided in (
        OutreachCampaign.objects.filter(status=OutreachCampaign.Status.APPROVED, decided_at__gte=since)
        .order_by("decided_at")
        .values_list("blood_group", "decided_at")
    ):
        last_contact[group] = (timezone.now() - decided).days
    used_30 = recent_demand(today)
    # Free units per group AND component (red cells, platelets, plasma, whole blood).
    by_component: dict[str, dict[str, int]] = {}
    for group, component, n in usable.values_list("blood_group", "component").annotate(n=Count("pk")):
        by_component.setdefault(group, {})[component] = n

    groups = []
    for row in stock_summary():
        group = str(row["blood_group"])
        forecast = forecasts.get(group)
        critical, low = levels.get(group, (10, 25))
        groups.append(
            {
                "blood_group": group,
                "available": row["available"],
                "status": row["status"],
                "critical_below": critical,
                "low_below": low,
                "forecast_7_days": float(forecast.next_7_days) if forecast else None,
                "forecast_30_days": float(forecast.next_30_days) if forecast else None,
                "used_last_30_days": used_30.get(group, 0),
                "expiring_3_days": expiring_3.get(group, 0),
                "expiring_7_days": expiring_7.get(group, 0),
                "units_requested_open": int(requested.get(group) or 0),
                "urgent_requests_open": urgent_open.get(group, 0),
                "outreach_draft_open": group in drafts,
                "days_since_last_outreach": last_contact.get(group),
                # How many donors COULD be asked (count only; the list itself never leaves the API).
                "donors_available": len(eligible_donors_for(group, today=today)),
                "components": {
                    c: by_component.get(group, {}).get(c, 0) for c in ("whole", "rbc", "platelets", "plasma")
                },
            }
        )
    first = next(iter(forecasts.values()), None)
    return {
        "today": today.isoformat(),
        "forecast_model": first.model if first else None,
        "forecast_run_date": first.run_date.isoformat() if first else None,
        "groups": groups,
    }


def _text(value: Any, limit: int) -> str:
    return str(value or "").strip()[:limit]


class AgentRunService(BaseService):
    """Store one agent run and carry out its allowed actions (POST /api/jobs/agent-run/)."""

    #: Only the live demo (S-62) sets this: the group whose 3-day pause and
    #: 7-day limit per donor are skipped.
    demo_group: str = ""

    @transaction.atomic
    def record(
        self, payload: dict[str, Any], *, source: str = AgentRun.Source.GITHUB_ACTIONS, trigger: str = ""
    ) -> AgentRun:
        today = timezone.localdate()
        used = payload.get("llm") or {}
        report = payload.get("report") or {}
        if (used.get("provider") or "template") == "template" and payload.get("facts"):
            written = write_briefing(payload["facts"])
            if written is not None:
                report = written[0]
                used = {"provider": written[1].provider, "model": written[1].model}
        run = AgentRun.objects.create(
            run_date=today,
            source=source,
            trigger=trigger[:40],
            llm_provider=_text(used.get("provider") or "template", 20),
            llm_model=_text(used.get("model"), 80),
            report_en=_text(report.get("en"), 2000),
            report_ar=_text(report.get("ar"), 2000),
            facts=payload.get("facts") or {},
        )
        proposals = notices = 0
        for item in payload.get("decisions") or []:
            decision = AgentDecision(
                run=run,
                agent=item.get("agent") if item.get("agent") in AgentDecision.Agent.values else "reports",
                action=item.get("action") if item.get("action") in AgentDecision.Action.values else "note",
                level=item.get("level") if item.get("level") in AgentDecision.Level.values else "ok",
                blood_group=item.get("blood_group") if item.get("blood_group") in BloodGroup.values else "",
                reason_en=_text((item.get("reason") or {}).get("en"), 300) or "-",
                reason_ar=_text((item.get("reason") or {}).get("ar"), 300) or "-",
                data=item.get("data") or {},
            )
            if decision.action == AgentDecision.Action.PROPOSE_OUTREACH:
                if decision.blood_group and proposals < MAX_PROPOSALS_PER_RUN:
                    decision.campaign = self._propose(decision, today)
                    proposals += decision.campaign is not None
                if decision.campaign is None:  # capped or cooling down: keep it as a logged note
                    decision.action = AgentDecision.Action.NOTE
                else:
                    # Autonomy (admin setting): a group running low does not wait for a human.
                    from .live import auto_send

                    sent = auto_send(
                        decision.campaign, decision.level, ignore_recent=decision.blood_group == self.demo_group
                    )
                    if sent:
                        decision.action = AgentDecision.Action.AUTO_SENT
                        decision.data = {**decision.data, "messages_sent": sent}
            elif decision.action == AgentDecision.Action.NOTIFY_STAFF:
                if notices < MAX_NOTICES_PER_RUN:
                    self._notify(decision)
                    notices += 1
                else:
                    decision.action = AgentDecision.Action.NOTE
            decision.save()
        self.audit(AuditAction.AGENT_RUN, target=run, decisions=run.decisions.count(), provider=run.llm_provider)
        return run

    def _propose(self, decision: AgentDecision, today: date) -> OutreachCampaign | None:
        """A shortage draft for the group; an existing draft is taken over (the agent reviewed it)."""
        group = decision.blood_group
        recent = OutreachCampaign.objects.filter(
            blood_group=group,
            status=OutreachCampaign.Status.APPROVED,
            decided_at__gte=timezone.now() - timedelta(days=OUTREACH_COOLDOWN_DAYS),
        )
        if group != self.demo_group and recent.exists():
            return None
        reason = (decision.reason_en[:200], decision.reason_ar[:200])
        draft = OutreachCampaign.objects.filter(
            kind=OutreachCampaign.Kind.SHORTAGE, blood_group=group, status=OutreachCampaign.Status.DRAFT
        ).first()
        if draft:
            draft.reason_en, draft.reason_ar = reason
            draft.proposed_by = "ai_agent"
            draft.save(update_fields=["reason_en", "reason_ar", "proposed_by", "updated_at"])
            return draft
        return OutreachService(actor=self.actor).propose(
            blood_group=group,
            reason=reason,
            proposed_by="ai_agent",
            today=today,
            ignore_recent=group == self.demo_group,
        )

    @staticmethod
    def _notify(decision: AgentDecision) -> None:
        NotificationService.notify_roles(
            [User.Role.STAFF],
            kind="system",
            title=(
                f"AI agent: {decision.blood_group or 'stock'} needs attention",
                f"الوكيل الذكي: {decision.blood_group or 'المخزون'} يحتاج إلى متابعة",
            ),
            body=(decision.reason_en[:300], decision.reason_ar[:300]),
            link="/dashboard/staff/inventory?expiring=7",
        )


def latest_runs(limit: int = 7) -> list[AgentRun]:
    """Newest runs with their decisions (admin/staff screen)."""
    return list(AgentRun.objects.prefetch_related("decisions")[:limit])
