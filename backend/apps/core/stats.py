"""Public, anonymous numbers for the home page (GET /api/stats/public/).

Why here: the numbers come from several apps; core is the only place that may
look across them for this read-only summary. Counts only, never personal data.
"""
from __future__ import annotations

from datetime import date

from django.apps import apps


def public_stats(*, today: date) -> dict[str, int]:
    """Registered donors, units collected this year, registered mobile units, partner hospitals."""
    Donor = apps.get_model("donors", "Donor")
    Donation = apps.get_model("donors", "Donation")
    MobileUnit = apps.get_model("places", "MobileUnit")
    Hospital = apps.get_model("blood_requests", "Hospital")
    return {
        "donors": Donor.objects.count(),
        "units_this_year": Donation.objects.filter(donated_on__year=today.year).count(),
        "mobile_units": MobileUnit.objects.filter(is_active=True, registration_valid_until__gte=today).count(),
        "hospitals": Hospital.objects.filter(is_active=True).count(),
    }
