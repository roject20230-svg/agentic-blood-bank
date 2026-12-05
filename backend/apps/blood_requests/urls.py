"""URL routes of the blood_requests app, mounted under /api/."""
from django.urls import path

from .views import (
    HospitalListView,
    UrgentRequestAdvanceView,
    UrgentRequestCreateView,
    UrgentRequestRejectView,
    UrgentRequestStatusView,
)

urlpatterns = [
    path("hospitals/", HospitalListView.as_view(), name="hospitals"),
    path("urgent-requests/", UrgentRequestCreateView.as_view(), name="urgent-requests"),
    path("urgent-requests/<str:code>/status/", UrgentRequestStatusView.as_view(), name="urgent-request-status"),
    path("urgent-requests/<str:code>/advance/", UrgentRequestAdvanceView.as_view(), name="urgent-request-advance"),
    path("urgent-requests/<str:code>/reject/", UrgentRequestRejectView.as_view(), name="urgent-request-reject"),
]
