"""URL routes of the places app, mounted under /api/."""
from django.urls import path

from .views import PlaceListView, UnitVerifyView, VanReportListCreateView, VanReportReviewView

urlpatterns = [
    path("places/", PlaceListView.as_view(), name="places"),
    path("mobile-units/verify/", UnitVerifyView.as_view(), name="mobile-unit-verify"),
    path("van-reports/", VanReportListCreateView.as_view(), name="van-reports"),
    path("van-reports/<int:pk>/", VanReportReviewView.as_view(), name="van-report-review"),
]
