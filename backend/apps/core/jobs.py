"""Daily jobs entry point.

Why it exists: the same function is run by Celery beat locally and by GitHub
Actions cron (via POST /api/jobs/run-daily/) in production, so the two paths
can never drift apart. Each job is isolated: one failing job is reported and
the others still run.
"""
from __future__ import annotations

import logging
from collections.abc import Callable

from django.utils import timezone

logger = logging.getLogger(__name__)


def expire_units() -> str:
    """FR-21: unreserved units past their date become expired."""
    from apps.inventory.services import InventoryService

    return f"{InventoryService().expire_overdue(today=timezone.localdate())} unit(s) expired"


def warn_expiring_units() -> str:
    """FR-22: tell staff about units expiring in the next 3 days."""
    from apps.accounts.models import User
    from apps.inventory.selectors import expiring_units
    from apps.notifications.services import NotificationService

    count = expiring_units(today=timezone.localdate()).count()
    if count:
        NotificationService.notify_roles(
            [User.Role.STAFF],
            kind="expiring_units",
            title=(f"{count} unit(s) expire within 3 days", f"{count} وحدة تنتهي صلاحيتها خلال 3 أيام"),
            body=("Use them first or plan a transfer.", "استخدمها أولًا أو خطّط لنقلها."),
            link="/dashboard/staff/inventory?expiring=3",
        )
    return f"{count} unit(s) expiring soon"


def propose_shortage_outreach() -> str:
    """FR-33/34: propose (never send) donor outreach for groups in critical stock.
    The AI agent will replace this rule; a human still approves every campaign."""
    from apps.inventory.selectors import stock_summary
    from apps.notifications.services import OutreachService

    critical = [row["blood_group"] for row in stock_summary() if row["status"] == "critical"]
    for group in critical:
        OutreachService().propose(
            blood_group=str(group),
            reason=(f"{group} stock is critical", f"مخزون فصيلة {group} في مستوى حرج"),
        )
    return f"outreach proposed for: {', '.join(map(str, critical)) or 'none'}"


JOBS: dict[str, Callable[[], str]] = {
    "expire_units": expire_units,
    "warn_expiring_units": warn_expiring_units,
    "propose_shortage_outreach": propose_shortage_outreach,
}


def run_daily() -> dict[str, str]:
    """Run every scheduled job and return a short report (job name -> one-line result)."""
    report: dict[str, str] = {}
    for name, job in JOBS.items():
        try:
            report[name] = job()
        except Exception:  # noqa: BLE001 - one failing job must not stop the others
            logger.exception("Daily job %s failed", name)
            report[name] = "failed"
    logger.info("Daily jobs finished: %s", report)
    return report
