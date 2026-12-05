"""URL routes of the core app, mounted under /api/."""
from django.urls import path

from .views import CompatibilityView, HealthView, PublicStatsView, RunDailyJobsView, StaffTodayView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("jobs/run-daily/", RunDailyJobsView.as_view(), name="run-daily-jobs"),
    path("stats/public/", PublicStatsView.as_view(), name="public-stats"),
    path("compatibility/", CompatibilityView.as_view(), name="compatibility"),  # S-01 "who can you give to?" widget
    path("dashboard/staff/", StaffTodayView.as_view(), name="dashboard-staff"),
]
