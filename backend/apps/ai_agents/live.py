"""Live AI agents: the same agent cycle, run INSIDE the API when something happens.

Before, the agents only ran once a day (06:00, GitHub Actions). Now they also wake up:
- on events that change the stock: units issued to a hospital, a unit discarded, an urgent
  request confirmed (`trigger_agents("units_issued")`, called after the change is saved);
- when staff press "Run now" (S-57).

Autonomy (admin setting, on by default): whenever a group (or one of its components) runs
low, the agent sends the donor alert itself, within safety limits (max donors per alert,
1 message per donor per week, 3-day cooldown per group, from the admin's minimum level).
Everything is logged (FR-60) and the admin can switch it off at any time: then every alert
waits for a human again (FR-34).
"""

from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from django.db import transaction
from django.utils import timezone

from apps.notifications.models import OutreachCampaign, OutreachRecipient
from apps.notifications.services import eligible_donors_for

from . import llm
from .models import AgentRun

logger = logging.getLogger(__name__)

#: Event runs are skipped if another event run happened this recently (a burst of 10 issued
#: units should wake the agents once, not 10 times).
EVENT_DEBOUNCE_MINUTES = 5


def _cycle():
    """The agent graph: ai/agents when the repo is there (local), else the copy in the API."""
    from .runner import load_graph

    graph = load_graph()
    if graph is None:
        from .cycle import graph  # type: ignore[no-redef]
    return graph


def run_agents_now(
    *, trigger: str, source: str, actor: Any = None, use_llm: bool = False, demo_group: str = ""
) -> AgentRun:
    """Run inventory watch -> donor outreach -> reports now, store and act on it.

    `demo_group` (live demo only, S-62): act for this group even if it was contacted this week."""
    from .agents import AgentRunService, build_context

    context = build_context(timezone.localdate())
    for row in context["groups"]:
        if row["blood_group"] == demo_group:
            row["days_since_last_outreach"] = None
            row["donors_available"] = len(
                eligible_donors_for(demo_group, today=timezone.localdate(), ignore_recent=True)
            )
    payload = _cycle().run_cycle(context, llm.complete_json if use_llm else None)
    service = AgentRunService(actor=actor)
    service.demo_group = demo_group
    return service.record(payload, source=source, trigger=trigger)


def trigger_agents(trigger: str) -> None:
    """Wake the agents after the current transaction commits. Never raises (an agent problem
    must not break issuing blood to a hospital)."""

    def _run() -> None:
        since = timezone.now() - timedelta(minutes=EVENT_DEBOUNCE_MINUTES)
        if AgentRun.objects.filter(source=AgentRun.Source.EVENT, created_at__gte=since).exists():
            return
        try:
            run_agents_now(trigger=trigger, source=AgentRun.Source.EVENT)
        except Exception:  # noqa: BLE001
            logger.exception("Live agent run (%s) failed", trigger)

    transaction.on_commit(_run)


LEVEL_RANK = {"medium": 1, "high": 2, "critical": 3}


def auto_send(campaign: OutreachCampaign, level: str = "critical", *, ignore_recent: bool = False) -> int:
    """Approve and send a draft as the AI agent, within the safety limits. Returns messages queued
    (0 when autonomy is off, the risk is below the admin's level, or nobody can be contacted)."""
    from apps.core.models import CentreSettings
    from apps.notifications.sending import MessageSender
    from apps.notifications.services import OutreachService

    settings_row = CentreSettings.load()
    if not settings_row.agent_auto_send or campaign.status != OutreachCampaign.Status.DRAFT:
        return 0
    if LEVEL_RANK.get(level, 0) < LEVEL_RANK[settings_row.agent_auto_min_level]:
        return 0
    keep = list(campaign.recipients.order_by("pk").values_list("pk", flat=True)[: settings_row.agent_auto_max_donors])
    OutreachRecipient.objects.filter(campaign=campaign).exclude(pk__in=keep).delete()
    sent = OutreachService(actor=None).approve(campaign, ignore_recent=ignore_recent)
    campaign.refresh_from_db()
    campaign.auto_sent = True
    campaign.proposed_by = "ai_agent"
    campaign.save(update_fields=["auto_sent", "proposed_by", "updated_at"])
    MessageSender().run()  # deliver now (quiet hours still respected), not tomorrow morning
    return sent


#: When a team member opens the dashboard and the agents have not looked for this long, they run.
WAKE_AFTER_MINUTES = 15


def wake_if_idle(*, trigger: str = "dashboard_opened") -> AgentRun | None:
    """Run the agents unless they already ran in the last WAKE_AFTER_MINUTES (any source)."""
    since = timezone.now() - timedelta(minutes=WAKE_AFTER_MINUTES)
    if AgentRun.objects.filter(created_at__gte=since).exists():
        return None
    return run_agents_now(trigger=trigger, source=AgentRun.Source.EVENT)
