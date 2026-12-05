"""URL routes of the core app, mounted under /api/."""
from django.urls import path

from .views import HealthView, RunDailyJobsView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("jobs/run-daily/", RunDailyJobsView.as_view(), name="run-daily-jobs"),
]
