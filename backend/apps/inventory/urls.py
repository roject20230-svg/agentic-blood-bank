"""URL routes of the inventory app, mounted under /api/."""
from django.urls import path

from .lab_views import (
    LabSummaryView,
    LabUnitView,
    RecordScreeningView,
    ScreeningQueueView,
    ScreeningResultListView,
)
from .views import BloodNeedsView, StockSummaryView, UnitDiscardView, UnitListView

urlpatterns = [
    path("stock/needs/", BloodNeedsView.as_view(), name="stock-needs"),
    path("stock/summary/", StockSummaryView.as_view(), name="stock-summary"),
    path("units/", UnitListView.as_view(), name="units"),
    path("units/<int:pk>/discard/", UnitDiscardView.as_view(), name="unit-discard"),
    # Lab S-40 / S-41
    path("dashboard/lab/", LabSummaryView.as_view(), name="dashboard-lab"),
    path("lab/queue/", ScreeningQueueView.as_view(), name="lab-queue"),
    path("lab/results/", ScreeningResultListView.as_view(), name="lab-results"),
    path("lab/units/<str:unit_number>/", LabUnitView.as_view(), name="lab-unit"),
    path("lab/units/<str:unit_number>/screening/", RecordScreeningView.as_view(), name="lab-screening"),
]
