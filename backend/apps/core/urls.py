from django.urls import path

from .views import health, run_daily_jobs

urlpatterns = [
    path("health/", health, name="health"),
    path("jobs/run-daily/", run_daily_jobs, name="run-daily-jobs"),
]
