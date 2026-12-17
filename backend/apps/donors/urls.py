"""URL routes of the donors app, mounted under /api/."""
from django.urls import path

from . import self_service as me
from .portal_views import CertificateView, DonorHomeView, LocationView, OwnDonationListView, PreferencesView
from .views import (
    DonorDetailView,
    DonorListCreateView,
    DonorLookupView,
    DonorRegisterView,
    EligibilityCheckView,
    RecordDonationView,
)

urlpatterns = [
    # Term-2 donor self-service: booking (FR-49), blood journey (FR-51), privacy centre (FR-57).
    path("me/appointments/", me.MyAppointmentsView.as_view(), name="donor-appointments"),
    path("me/appointments/<str:code>/cancel/", me.CancelAppointmentView.as_view(), name="donor-appointment-cancel"),
    path("appointments/", me.StaffAppointmentsView.as_view(), name="staff-appointments"),
    path("me/journey/", me.JourneyView.as_view(), name="donor-journey"),
    path("me/privacy/", me.PrivacyView.as_view(), name="donor-privacy"),
    path("me/export/", me.ExportView.as_view(), name="donor-export"),
    path("me/delete-request/", me.DeleteRequestView.as_view(), name="donor-delete-request"),
    # Donor dashboard (S-10…S-12): the logged-in donor's own data only.
    path("me/donor/", DonorHomeView.as_view(), name="donor-home"),
    path("me/donations/", OwnDonationListView.as_view(), name="donor-donations"),
    path("me/donations/<int:pk>/certificate/", CertificateView.as_view(), name="donor-certificate"),
    path("me/preferences/", PreferencesView.as_view(), name="donor-preferences"),
    path("me/location/", LocationView.as_view(), name="donor-location"),
    path("donors/register/", DonorRegisterView.as_view(), name="donor-register"),
    path("eligibility/check/", EligibilityCheckView.as_view(), name="eligibility-check"),
    path("donors/", DonorListCreateView.as_view(), name="donors"),
    path("donors/lookup/", DonorLookupView.as_view(), name="donor-lookup"),
    path("donors/<str:donor_code>/", DonorDetailView.as_view(), name="donor-detail"),
    path("donations/", RecordDonationView.as_view(), name="donations"),
]
