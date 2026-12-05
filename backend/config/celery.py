"""Celery app — used in local development only.

In production (free hosting) the same daily work is triggered by GitHub Actions
calling POST /api/jobs/run-daily/, so both paths run apps.core.jobs.run_daily().
"""
import os

from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("bloodbank")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "daily-jobs": {"task": "apps.core.tasks.run_daily_task", "schedule": crontab(hour=6, minute=0)},
}
