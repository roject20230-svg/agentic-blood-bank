"""S-62 "Live demo": show the agents working, in one minute, in front of the committee.

start(group)  hold most of the group's free bags aside -> run the real agents -> return what
              they saw, decided and wrote (nothing is faked: it is the normal agent cycle).
end()         put the same bags back and remove the alert the show created, so the donors and
              the group are free again and the demo can be repeated.

Safety: refused unless DEMO_MODE is on; one show at a time; ends by itself after 30 minutes
(checked when the page is opened and by the hourly agents). Messages to the synthetic donors
are logged, never sent, exactly as in the rest of the demo site.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.core.exceptions import Conflict
from apps.core.services import BaseService
from apps.inventory.models import BloodUnit
from apps.notifications.models import OutboundMessage, OutreachCampaign
from apps.notifications.personal import places_for, shortage_body
from apps.notifications.services import eligible_donors_for

from .agents import build_context
from .live import run_agents_now
from .models import AgentDecision, AgentRun, DemoShow

#: Free bags left during the show: low enough to be critical for every group.
KEEP_UNITS = 2
#: A group needs at least this many free bags, so the drop is easy to see.
MIN_UNITS = 10
AUTO_END_MINUTES = 30


class AuditAction:
    STARTED = "demo_show.started"
    ENDED = "demo_show.ended"


def is_enabled() -> bool:
    return bool(getattr(settings, "DEMO_MODE", False))


def current_show() -> DemoShow | None:
    return DemoShow.objects.filter(ended_at__isnull=True).select_related("run").first()


def group_options() -> list[dict[str, Any]]:
    """The 8 groups, best choice first. `ready`: enough stock, donors to ask, and no alert
    waiting for approval (the show must never touch a real draft). The 3-day pause per
    group and the 7-day limit per donor are skipped for the show: the hourly agents use both up on
    a busy week, and the show's own alert is removed when it ends."""
    options = []
    today = timezone.localdate()
    for g in build_context(today)["groups"]:
        donors = len(eligible_donors_for(g["blood_group"], today=today, ignore_recent=True))
        options.append(
            {
                "blood_group": g["blood_group"],
                "available": g["available"],
                "donors_available": donors,
                "ready": g["available"] >= MIN_UNITS and donors > 0 and not g["outreach_draft_open"],
            }
        )
    return sorted(options, key=lambda o: (not o["ready"], -o["available"]))


def _sample(campaign: OutreachCampaign) -> dict[str, str]:
    """The message as the first alerted donor reads it, in both languages."""
    first = campaign.recipients.select_related("donor__user").order_by("pk").first()
    if first is None:
        return {"en": campaign.message_en, "ar": campaign.message_ar}
    place = places_for([first.donor])[first.donor_id]
    return {lang: shortage_body(first.donor, campaign.blood_group, place, lang) for lang in ("en", "ar")}


def show_result(show: DemoShow) -> dict[str, Any]:
    """Everything the page tells, step by step."""
    decision = None
    if show.run_id:
        decision = (
            AgentDecision.objects.filter(run_id=show.run_id, blood_group=show.blood_group, agent="donor_outreach")
            .select_related("campaign")
            .first()
        )
    campaign = decision.campaign if decision else None
    return {
        "blood_group": show.blood_group,
        "stock_before": show.stock_before,
        "stock_after": show.stock_after,
        "started_at": show.started_at,
        "ends_at": show.started_at + timedelta(minutes=AUTO_END_MINUTES),
        "decision": decision
        and {
            "action": decision.action,
            "level": decision.level,
            "reason": {"en": decision.reason_en, "ar": decision.reason_ar},
            "days_of_cover": decision.data.get("days_of_cover"),
        },
        "messages": OutboundMessage.objects.filter(campaign=campaign).count() if campaign else 0,
        "message_text": _sample(campaign) if campaign else None,
        "briefing": {"en": show.run.report_en, "ar": show.run.report_ar} if show.run else None,
        "llm_provider": show.run.llm_provider if show.run else "template",
    }


class DemoShowService(BaseService):
    def start(self, blood_group: str) -> DemoShow:
        if not is_enabled():
            raise Conflict("The live demo only works on the demo site.", code="demo_mode_off")
        end_if_overdue()
        if current_show():
            raise Conflict("A live demo is already running.", code="demo_running")
        if not any(o["ready"] for o in group_options() if o["blood_group"] == blood_group):
            raise Conflict("This group cannot be shown now.", code="demo_group_not_ready")
        show = self._hold(blood_group)
        try:
            show.run = run_agents_now(
                trigger="demo_show",
                source=AgentRun.Source.MANUAL,
                actor=self.actor,
                use_llm=True,
                demo_group=blood_group,
            )
        except Exception:
            self.end()  # never leave the stock low because the agents failed
            raise
        show.save(update_fields=["run"])
        return show

    @transaction.atomic
    def _hold(self, blood_group: str) -> DemoShow:
        free = list(
            BloodUnit.objects.select_for_update()
            .filter(blood_group=blood_group, status=BloodUnit.Status.AVAILABLE)
            .order_by("expires_on", "pk")
            .values_list("pk", flat=True)
        )
        if len(free) < MIN_UNITS:
            raise Conflict("This group has too few units to show a drop.", code="demo_group_too_low")
        held = free[KEEP_UNITS:]
        try:
            with transaction.atomic():
                show = DemoShow.objects.create(
                    blood_group=blood_group,
                    stock_before=len(free),
                    stock_after=KEEP_UNITS,
                    held_unit_ids=held,
                    started_by=self.actor,
                )
        except IntegrityError as exc:
            raise Conflict("A live demo is already running.", code="demo_running") from exc
        BloodUnit.objects.filter(pk__in=held).update(status=BloodUnit.Status.HELD, updated_at=timezone.now())
        self.audit(AuditAction.STARTED, target=show, blood_group=blood_group, held=len(held))
        return show

    @transaction.atomic
    def end(self) -> DemoShow | None:
        """Put the bags back and remove the show's alert. Safe to call twice."""
        show = DemoShow.objects.select_for_update().filter(ended_at__isnull=True).first()
        if show is None:
            return None
        now, today = timezone.now(), timezone.localdate()
        held = BloodUnit.objects.filter(pk__in=show.held_unit_ids, status=BloodUnit.Status.HELD)
        held.filter(expires_on__lt=today).update(status=BloodUnit.Status.EXPIRED, updated_at=now)
        held.filter(expires_on__gte=today).update(status=BloodUnit.Status.AVAILABLE, updated_at=now)
        # Every shortage alert for the group made during the show exists only because of it.
        campaigns = OutreachCampaign.objects.filter(
            kind=OutreachCampaign.Kind.SHORTAGE,
            blood_group=show.blood_group,
            proposed_by="ai_agent",
            created_at__gte=show.started_at,
        )
        OutboundMessage.objects.filter(campaign__in=campaigns).delete()
        campaigns.delete()
        show.ended_at = now
        show.save(update_fields=["ended_at"])
        self.audit(AuditAction.ENDED, target=show, blood_group=show.blood_group)
        return show


def end_if_overdue() -> None:
    show = current_show()
    if show and show.started_at < timezone.now() - timedelta(minutes=AUTO_END_MINUTES):
        DemoShowService().end()
