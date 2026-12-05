"""Daily jobs. Called by Celery beat locally and by GitHub Actions in production."""
import logging

logger = logging.getLogger(__name__)


def run_daily() -> dict:
    """Run every scheduled job and return a short report.

    Each sprint adds its job here, for example:
      - inventory: mark expired units, alert on units expiring in 3 days (FR-21, FR-22)
      - ai_agents: 7/30-day forecast + shortage alert (FR-31..33)
      - ai_agents: prepare donor outreach list for staff approval (FR-34)
    """
    report: dict[str, str] = {}
    logger.info("Daily jobs finished: %s", report)
    return report
