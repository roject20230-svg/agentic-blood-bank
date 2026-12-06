"""URL routes of the blood_requests app, mounted under /api/."""

from django.urls import path

from .hospital_views import (
    HospitalSummaryView,
    HospitalUrgentConfirmView,
    HospitalUrgentListView,
    HospitalUrgentRejectView,
    OwnRequestCancelView,
    OwnRequestDetailView,
    OwnRequestListCreateView,
)
from .views import (
    HospitalListView,
    HospitalRequestDetailView,
    HospitalRequestIssueView,
    HospitalRequestQueueView,
    HospitalRequestRejectView,
    HospitalRequestReleaseView,
    HospitalRequestReserveView,
    UrgentRequestAdvanceView,
    UrgentRequestCreateView,
    UrgentRequestRejectView,
    UrgentRequestStaffListView,
    UrgentRequestStatusView,
    UrgentRequestVerifyView,
)

urlpatterns = [
    # Hospital requester portal (S-20…S-23): own hospital only.
    path("dashboard/hospital/", HospitalSummaryView.as_view(), name="dashboard-hospital"),
    path("hospital/requests/", OwnRequestListCreateView.as_view(), name="hospital-own-requests"),
    path("hospital/requests/<str:code>/", OwnRequestDetailView.as_view(), name="hospital-own-request"),
    path("hospital/requests/<str:code>/cancel/", OwnRequestCancelView.as_view(), name="hospital-own-request-cancel"),
    path("hospital/urgent-requests/", HospitalUrgentListView.as_view(), name="hospital-urgent"),
    path(
        "hospital/urgent-requests/<str:code>/confirm/",
        HospitalUrgentConfirmView.as_view(),
        name="hospital-urgent-confirm",
    ),
    path(
        "hospital/urgent-requests/<str:code>/reject/", HospitalUrgentRejectView.as_view(), name="hospital-urgent-reject"
    ),
    path("hospitals/", HospitalListView.as_view(), name="hospitals"),
    path("urgent-requests/", UrgentRequestCreateView.as_view(), name="urgent-requests"),
    path("urgent-requests/review/", UrgentRequestStaffListView.as_view(), name="urgent-requests-review"),
    path("urgent-requests/<str:code>/verify/", UrgentRequestVerifyView.as_view(), name="urgent-request-verify"),
    path("hospital-requests/", HospitalRequestQueueView.as_view(), name="hospital-requests"),
    path("hospital-requests/<str:code>/", HospitalRequestDetailView.as_view(), name="hospital-request-detail"),
    path(
        "hospital-requests/<str:code>/reserve/", HospitalRequestReserveView.as_view(), name="hospital-request-reserve"
    ),
    path(
        "hospital-requests/<str:code>/release/", HospitalRequestReleaseView.as_view(), name="hospital-request-release"
    ),
    path("hospital-requests/<str:code>/issue/", HospitalRequestIssueView.as_view(), name="hospital-request-issue"),
    path("hospital-requests/<str:code>/reject/", HospitalRequestRejectView.as_view(), name="hospital-request-reject"),
    path("urgent-requests/<str:code>/status/", UrgentRequestStatusView.as_view(), name="urgent-request-status"),
    path("urgent-requests/<str:code>/advance/", UrgentRequestAdvanceView.as_view(), name="urgent-request-advance"),
    path("urgent-requests/<str:code>/reject/", UrgentRequestRejectView.as_view(), name="urgent-request-reject"),
]
