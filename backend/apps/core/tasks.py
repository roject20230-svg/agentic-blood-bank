from celery import shared_task

from .jobs import run_daily


@shared_task
def run_daily_task() -> dict:
    return run_daily()
