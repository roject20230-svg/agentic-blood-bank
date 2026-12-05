"""URL routes of the places app, mounted under /api/."""
from django.urls import path

from .views import (
    MobileUnitListCreateView,
    MobileUnitUpdateView,
    PlaceListView,
    UnitVerifyView,
    VanReportListCreateView,
    VanReportReviewView,
    VisitDetailView,
    VisitListCreateView,
)

urlpatterns = [
    path("places/", PlaceListView.as_view(), name="places"),
    path("mobile-units/verify/", UnitVerifyView.as_view(), name="mobile-unit-verify"),
    path("mobile-units/", MobileUnitListCreateView.as_view(), name="mobile-units"),
    path("mobile-units/<str:code>/", MobileUnitUpdateView.as_view(), name="mobile-unit-detail"),
    path("visits/", VisitListCreateView.as_view(), name="visits"),
    path("visits/<int:pk>/", VisitDetailView.as_view(), name="visit-detail"),
    path("van-reports/", VanReportListCreateView.as_view(), name="van-reports"),
    path("van-reports/<int:pk>/", VanReportReviewView.as_view(), name="van-report-review"),
]
