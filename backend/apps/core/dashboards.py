"""Read-only summaries that look across apps for dashboard home screens.

Why here: a "today" screen needs counts from inventory, requests, outreach and
places at once; core is the one place allowed to read across apps for summaries.
"""

from __future__ import annotations

from datetime import date, timedelta

from django.apps import apps
from django.db.models import Q


def staff_today(*, today: date) -> dict[str, object]:
    """S-30: counts for the KPI cards and the short work lists."""
    BloodUnit = apps.get_model("inventory", "BloodUnit")
    HospitalRequest = apps.get_model("blood_requests", "HospitalRequest")
    UrgentRequest = apps.get_model("blood_requests", "UrgentRequest")
    OutreachCampaign = apps.get_model("notifications", "OutreachCampaign")
    VanReport = apps.get_model("places", "VanReport")
    UnitVisit = apps.get_model("places", "UnitVisit")
    Donation = apps.get_model("donors", "Donation")

    usable = BloodUnit.objects.filter(status__in=("quarantine", "available", "reserved"))
    return {
        "urgent_to_verify": UrgentRequest.objects.filter(stage="received", rejected=False).count(),
        "requests_open": HospitalRequest.objects.filter(status__in=HospitalRequest.OPEN).count(),
        "requests_due_today": HospitalRequest.objects.filter(
            status__in=HospitalRequest.OPEN, needed_by__date__lte=today
        ).count(),
        "units_available": BloodUnit.objects.filter(status="available").count(),
        "units_quarantine": BloodUnit.objects.filter(status="quarantine").count(),
        "units_expiring_3d": usable.filter(expires_on__gte=today, expires_on__lte=today + timedelta(days=3)).count(),
        "outreach_drafts": OutreachCampaign.objects.filter(status="draft").count(),
        "van_reports_new": VanReport.objects.filter(status="new").count(),
        "donations_today": Donation.objects.filter(donated_on=today).count(),
        "visits_today": list(
            UnitVisit.objects.filter(date=today)
            .select_related("unit")
            .values("unit__code", "name_en", "name_ar", "opens", "closes")
        ),
        "next_requests": list(
            HospitalRequest.objects.filter(status__in=HospitalRequest.OPEN)
            .filter(Q(needed_by__date__lte=today + timedelta(days=1)) | Q(urgency="critical"))
            .order_by("needed_by")
            .values(
                "code",
                "blood_group",
                "component",
                "units",
                "urgency",
                "needed_by",
                "status",
                "hospital__name_en",
                "hospital__name_ar",
            )[:5]
        ),
    }
