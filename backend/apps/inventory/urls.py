"""URL routes of the inventory app, mounted under /api/."""
from django.urls import path

from .views import BloodNeedsView, StockSummaryView, UnitDiscardView, UnitListView

urlpatterns = [
    path("stock/needs/", BloodNeedsView.as_view(), name="stock-needs"),
    path("stock/summary/", StockSummaryView.as_view(), name="stock-summary"),
    path("units/", UnitListView.as_view(), name="units"),
    path("units/<int:pk>/discard/", UnitDiscardView.as_view(), name="unit-discard"),
]
