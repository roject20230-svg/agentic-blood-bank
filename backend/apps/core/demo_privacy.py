"""Keep the public demo synthetic (CLAUDE.md: "only synthetic data", DEMO_MODE).

People who tried the live demo signed up with their real names, e-mails and phone numbers,
and some test requests carry junk values. `anonymise()` replaces those personal fields with
synthetic ones. Usernames, passwords, roles and history are kept, so everyone can still log in.
It runs once as a data migration (core 0009) and only when DEMO_MODE is on.
"""

from __future__ import annotations

from typing import Any

SAFE_DOMAINS = ("@example.com", "@example.org")
FIRST_M = ["Ahmed", "Mohamed", "Mahmoud", "Omar", "Youssef", "Karim", "Mostafa", "Hassan", "Tarek", "Amr", "Ali"]
LAST = ["Hassan", "Ibrahim", "Mahmoud", "Saeed", "Fathy", "Nabil", "Adel", "Kamal", "Mostafa", "Samir", "Fouad"]
SYNTHETIC_PHONE_PREFIX = "0100000"

#: One-off junk values typed while testing the live demo.
JUNK_FIXES = {
    ("UrgentRequest", "UR-2026-87308", "ward"): "ICU",
    ("HospitalRequest", "HR-2026-48069", "patient_ref"): "KA-1417",
}


def _phone(n: int) -> str:
    return f"{SYNTHETIC_PHONE_PREFIX}{n % 10_000:04d}"


def anonymise(User: Any, UrgentRequest: Any, HospitalRequest: Any, AccessRequest: Any, CentreSettings: Any) -> dict:
    """Replace real-looking personal fields with synthetic ones. Returns counts per model."""
    counts = {"users": 0, "urgent": 0, "access": 0, "junk": 0, "settings": 0}
    for u in User.objects.filter(is_demo_account=False).order_by("pk"):
        if u.email and u.email.lower().endswith(SAFE_DOMAINS):
            continue
        u.first_name = FIRST_M[u.pk % len(FIRST_M)]
        u.last_name = LAST[(u.pk // len(FIRST_M)) % len(LAST)]
        u.email = f"{u.username}@example.com"
        if u.phone and not u.phone.startswith(SYNTHETIC_PHONE_PREFIX):
            u.phone = _phone(u.pk)
        u.save(update_fields=["first_name", "last_name", "email", "phone"])
        counts["users"] += 1
    for r in UrgentRequest.objects.exclude(contact_phone__startswith=SYNTHETIC_PHONE_PREFIX).order_by("pk"):
        r.contact_name = f"Dr. {FIRST_M[r.pk % len(FIRST_M)]} {LAST[r.pk % len(LAST)]}"
        r.contact_phone = _phone(r.pk)
        r.save(update_fields=["contact_name", "contact_phone"])
        counts["urgent"] += 1
    for a in AccessRequest.objects.order_by("pk"):
        if a.work_email.lower().endswith(SAFE_DOMAINS) and a.work_phone.startswith(SYNTHETIC_PHONE_PREFIX):
            continue
        a.full_name = f"{FIRST_M[a.pk % len(FIRST_M)]} {LAST[a.pk % len(LAST)]}"
        a.work_email = f"access{a.pk}@example.com"
        a.work_phone = _phone(a.pk)
        a.save(update_fields=["full_name", "work_email", "work_phone"])
        counts["access"] += 1
    for (model, code, field), value in JUNK_FIXES.items():
        M = {"UrgentRequest": UrgentRequest, "HospitalRequest": HospitalRequest}[model]
        counts["junk"] += M.objects.filter(code=code).update(**{field: value})
    s = CentreSettings.objects.filter(pk=1).first()
    if s is not None and (not s.contact_phone or not s.contact_email):
        s.contact_phone = s.contact_phone or "0200000100"
        s.contact_email = s.contact_email or "centre@example.com"
        s.save(update_fields=["contact_phone", "contact_email"])
        counts["settings"] = 1
    return counts
