"""URL routes of the donors app, mounted under /api/."""
from django.urls import path

from .views import DonorRegisterView, EligibilityCheckView

urlpatterns = [
    path("donors/register/", DonorRegisterView.as_view(), name="donor-register"),
    path("eligibility/check/", EligibilityCheckView.as_view(), name="eligibility-check"),
]
