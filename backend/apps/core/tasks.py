"""Celery tasks (local development only; production uses GitHub Actions cron)."""
from celery import shared_task

from .jobs import run_daily


@shared_task
def run_daily_task() -> dict[str, str]:
    """Celery wrapper around `run_daily()` so beat can schedule it."""
    return run_daily()
