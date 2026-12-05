"""Daily jobs entry point.

Why it exists: the same function is run by Celery beat locally and by GitHub
Actions cron (via POST /api/jobs/run-daily/) in production, so the two paths
can never drift apart.
"""
from __future__ import annotations

import logging

logger = logging.getLogger(__name__)


def run_daily() -> dict[str, str]:
    """Run every scheduled job and return a short report (job name -> one-line result).

    Each sprint adds its job here, for example:
      - inventory: mark expired units, alert on units expiring in 3 days (FR-21, FR-22)
      - ai_agents: 7/30-day forecast + shortage alert (FR-31..33)
      - ai_agents: prepare donor outreach list for staff approval (FR-34)
    """
    report: dict[str, str] = {}
    logger.info("Daily jobs finished: %s", report)
    return report
