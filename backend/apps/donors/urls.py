"""URL routes of the donors app, mounted under /api/."""
from django.urls import path

from .views import (
    DonorDetailView,
    DonorListCreateView,
    DonorLookupView,
    DonorRegisterView,
    EligibilityCheckView,
    RecordDonationView,
)

urlpatterns = [
    path("donors/register/", DonorRegisterView.as_view(), name="donor-register"),
    path("eligibility/check/", EligibilityCheckView.as_view(), name="eligibility-check"),
    path("donors/", DonorListCreateView.as_view(), name="donors"),
    path("donors/lookup/", DonorLookupView.as_view(), name="donor-lookup"),
    path("donors/<str:donor_code>/", DonorDetailView.as_view(), name="donor-detail"),
    path("donations/", RecordDonationView.as_view(), name="donations"),
]
