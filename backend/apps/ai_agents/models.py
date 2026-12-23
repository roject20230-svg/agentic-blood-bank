"""Demand history and stored forecasts (S-51; AI-01…05).

Forecasts are computed once a day (run_daily / GitHub Actions) and stored here;
the admin screen only reads them, never computes on page load.
"""

from __future__ import annotations

from django.db import models
from django.db.models import Q

from apps.core.reference import BloodGroup


class DailyDemand(models.Model):
    """Units issued to hospitals per group per day: the series the forecasters learn from."""

    class Source(models.TextChoices):
        ISSUED = "issued", "Issued units"
        SYNTHETIC = "synthetic", "Synthetic (demo history)"

    day = models.DateField()
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    units = models.PositiveIntegerField()
    source = models.CharField(max_length=10, choices=Source.choices, default=Source.ISSUED)

    class Meta:
        ordering = ["day", "blood_group"]
        constraints = [models.UniqueConstraint(fields=["day", "blood_group"], name="daily_demand_unique_day_group")]

    def __str__(self) -> str:
        return f"{self.day} {self.blood_group}: {self.units}"


class DemandForecast(models.Model):
    """One group's forecast made on `run_date`: units needed in the next 7 and 30 days."""

    class Model(models.TextChoices):
        MOVING_AVERAGE = "moving_average", "Moving average (fallback)"
        PROPHET = "prophet", "Prophet"
        XGBOOST = "xgboost", "XGBoost"

    run_date = models.DateField(db_index=True)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    next_7_days = models.DecimalField(max_digits=8, decimal_places=1)
    next_30_days = models.DecimalField(max_digits=8, decimal_places=1)
    model = models.CharField(max_length=20, choices=Model.choices)
    #: Backtest mean absolute error, units per day (empty when history is too short).
    mae = models.DecimalField(max_digits=8, decimal_places=3, null=True, blank=True)
    created_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-run_date", "blood_group"]
        constraints = [
            models.UniqueConstraint(fields=["run_date", "blood_group"], name="forecast_unique_run_group"),
            models.CheckConstraint(
                condition=Q(next_7_days__gte=0) & Q(next_30_days__gte=0), name="forecast_not_negative"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.run_date} {self.blood_group} ({self.model})"


class AgentRun(models.Model):
    """One daily cycle of the agents (FR-60: every agent decision is logged).

    The coordinator (ai/agents/graph.py) reads the context, the agents decide, and the
    API stores the run here and carries out only the allowed actions (AgentDecision.Action).
    """

    class Source(models.TextChoices):
        GITHUB_ACTIONS = "github_actions", "GitHub Actions (daily)"
        LOCAL = "local", "Local command"
        #: Woken up by something that changed the stock (units issued, urgent request confirmed…).
        EVENT = "event", "Live (event)"
        #: "Run now" pressed by staff or an admin.
        MANUAL = "manual", "Run now"
        #: Every hour, all day (GitHub Actions cron -> POST /api/jobs/agents/).
        SCHEDULE = "schedule", "Every hour"

    run_date = models.DateField(db_index=True)
    source = models.CharField(max_length=20, choices=Source.choices, default=Source.GITHUB_ACTIONS)
    #: What woke the agents up (event runs): e.g. "units_issued", "urgent_verified", "manual".
    trigger = models.CharField(max_length=40, blank=True)
    #: "groq" / "gemini" / "ollama", or "template" when no LLM answered (the text is then written by rules).
    llm_provider = models.CharField(max_length=20, default="template")
    llm_model = models.CharField(max_length=80, blank=True)
    #: Daily briefing for staff and admins (Reports agent), in both languages.
    report_en = models.TextField(max_length=2000, blank=True)
    report_ar = models.TextField(max_length=2000, blank=True)
    #: Aggregate numbers the agents saw (counts per group only, no personal data).
    facts = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"agent run {self.run_date} ({self.llm_provider})"


class AgentDecision(models.Model):
    """One decision of one agent inside a run, with its reason in both languages."""

    class Agent(models.TextChoices):
        INVENTORY_WATCH = "inventory_watch", "Inventory watch"
        DONOR_OUTREACH = "donor_outreach", "Donor outreach"
        REPORTS = "reports", "Reports"

    class Action(models.TextChoices):
        #: Draft an outreach campaign; a human approves it before anything is sent (FR-34).
        PROPOSE_OUTREACH = "propose_outreach", "Proposed donor outreach"
        #: In-app notice to staff (e.g. units that will expire before they are needed).
        NOTIFY_STAFF = "notify_staff", "Notified staff"
        #: Observation only: logged, nothing done.
        NOTE = "note", "Note"
        #: Critical shortage and autonomy on: the agent sent the alert itself, within the safety
        #: limits (CentreSettings.agent_auto_send / agent_auto_max_donors, 1 message/donor/week).
        AUTO_SENT = "auto_sent", "Sent donor alert automatically"

    class Level(models.TextChoices):
        CRITICAL = "critical", "Critical"
        HIGH = "high", "High"
        MEDIUM = "medium", "Medium"
        OK = "ok", "OK"

    run = models.ForeignKey(AgentRun, on_delete=models.CASCADE, related_name="decisions")
    agent = models.CharField(max_length=20, choices=Agent.choices)
    action = models.CharField(max_length=20, choices=Action.choices)
    level = models.CharField(max_length=10, choices=Level.choices, default=Level.OK)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices, blank=True)
    reason_en = models.CharField(max_length=300)
    reason_ar = models.CharField(max_length=300)
    data = models.JSONField(default=dict, blank=True)
    campaign = models.ForeignKey(
        "notifications.OutreachCampaign", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        ordering = ["run", "id"]

    def __str__(self) -> str:
        return f"{self.agent}: {self.action} {self.blood_group}"


class AssistantFeedback(models.Model):
    """ "Was this helpful?" on an assistant answer (FR-61). Anonymous on purpose: no question,
    no answer text, no user, no IP: only the vote and what kind of answer it was."""

    helpful = models.BooleanField()
    lang = models.CharField(max_length=2)
    #: Who wrote the answer: an LLM provider, "template" (approved text) or "policy" (refusal).
    provider = models.CharField(max_length=20, blank=True)
    refused = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{'👍' if self.helpful else '👎'} {self.lang} {self.provider}"


class DemoShow(models.Model):
    """The "live demo" for the project discussion (S-61): one blood group runs low on purpose,
    the agents notice and act, then everything is put back.

    Only while DEMO_MODE is on (synthetic data). The units are not deleted or issued: they are
    held aside (BloodUnit.Status.HELD) and their ids kept here, so ending the show
    returns exactly the same bags. One show at a time; it ends by itself after 30 minutes.
    """

    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    stock_before = models.PositiveIntegerField()
    stock_after = models.PositiveIntegerField()
    held_unit_ids = models.JSONField(default=list)
    run = models.ForeignKey(AgentRun, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    started_by = models.ForeignKey("accounts.User", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-started_at"]
        constraints = [
            models.UniqueConstraint(
                models.Value(1), condition=Q(ended_at__isnull=True), name="one_demo_show_at_a_time"
            )
        ]

    def __str__(self) -> str:
        return f"demo show {self.blood_group} ({'ended' if self.ended_at else 'running'})"
