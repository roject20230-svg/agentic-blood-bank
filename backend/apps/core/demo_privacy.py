"""Keep the public demo synthetic (CLAUDE.md: "only synthetic data", DEMO_MODE).

People who tried the live demo signed up with their real names, e-mails and phone numbers,
and some test requests carry junk values. `anonymise()` replaces those personal fields with
synthetic ones. Usernames, passwords, roles, donor codes and donation history are kept, so
everyone can still log in and every link stays valid.

What counts as synthetic (left alone):
- the five demo logins (`is_demo_account`);
- accounts with an example.com / example.org e-mail;
- the seeded donors (`donor0001`, `signup1`...) that have no e-mail.

It runs once as data migrations core 0009 and 0010 (only when DEMO_MODE is on) and can be re-run with
`python manage.py anonymise_demo`. Running it twice changes nothing the second time.
"""

from __future__ import annotations

import re
from typing import Any

SAFE_DOMAINS = ("@example.com", "@example.org")
#: Usernames the seed command creates for synthetic donors (apps/core/management/commands/seed.py).
SEEDED_USERNAME = re.compile(r"^(donor\d{4}|signup\d+)$")
# Same Egyptian-style names as the seed command.
FIRST_M = ["Ahmed", "Mohamed", "Mahmoud", "Omar", "Youssef", "Karim", "Mostafa", "Hassan", "Tarek", "Amr", "Ali"]
FIRST_F = ["Mariam", "Nour", "Salma", "Aya", "Hana", "Mona", "Dina", "Rania", "Laila", "Yasmin", "Farida"]
LAST = ["Hassan", "Ibrahim", "Mahmoud", "Saeed", "Fathy", "Nabil", "Adel", "Kamal", "Mostafa", "Samir", "Fouad"]
SYNTHETIC_PHONE_PREFIX = "0100000"
#: Seeded urgent-request contacts all use 0100... numbers; anything else was typed by a person.
SEEDED_CONTACT_PREFIX = "0100"

#: One-off junk values typed while testing the live demo.
JUNK_FIXES = {
    ("UrgentRequest", "UR-2026-87308", "ward"): "ICU",
    ("HospitalRequest", "HR-2026-48069", "patient_ref"): "KA-1417",
}


def _phone(n: int) -> str:
    return f"{SYNTHETIC_PHONE_PREFIX}{n % 10_000:04d}"


def _name(n: int, female: bool = False) -> tuple[str, str]:
    """A varied, deterministic synthetic name for row `n` (7 and 3 are coprime with 11)."""
    names = FIRST_F if female else FIRST_M
    return names[(n * 7) % len(names)], LAST[(n * 3 + n // len(LAST)) % len(LAST)]


def _name_from_0009(n: int) -> tuple[str, str]:
    """The name the first version of migration core 0009 gave to row `n` (always male)."""
    return FIRST_M[n % len(FIRST_M)], LAST[(n // len(FIRST_M)) % len(LAST)]


def repair_names_from_0009(User: Any, Donor: Any) -> int:
    """Migration core 0010: the first version of 0009 also renamed the seeded donors, with male
    names only. Give exactly those rows (name still equal to what 0009 wrote) a varied name that
    matches the donor's sex. Returns how many rows changed."""
    female_ids = set(Donor.objects.filter(sex="female").values_list("user_id", flat=True))
    changed = 0
    for u in User.objects.filter(is_demo_account=False).order_by("pk"):
        if (u.first_name, u.last_name) != _name_from_0009(u.pk):
            continue
        u.first_name, u.last_name = _name(u.pk, female=u.pk in female_ids)
        u.save(update_fields=["first_name", "last_name"])
        changed += 1
    return changed


def is_synthetic_user(u: Any) -> bool:
    email = (u.email or "").lower()
    if u.is_demo_account or email.endswith(SAFE_DOMAINS):
        return True
    return not email and bool(SEEDED_USERNAME.match(u.username))


def anonymise(
    User: Any, Donor: Any, UrgentRequest: Any, HospitalRequest: Any, AccessRequest: Any, CentreSettings: Any
) -> dict:
    """Replace real-looking personal fields with synthetic ones. Returns counts per model."""
    counts = {"users": 0, "urgent": 0, "access": 0, "junk": 0, "settings": 0}
    female_ids = set(Donor.objects.filter(sex="female").values_list("user_id", flat=True))
    for u in User.objects.order_by("pk"):
        if is_synthetic_user(u):
            continue
        u.first_name, u.last_name = _name(u.pk, female=u.pk in female_ids)
        u.email = f"{u.username}@example.com"
        if u.phone and not u.phone.startswith(SYNTHETIC_PHONE_PREFIX):
            u.phone = _phone(u.pk)
        u.save(update_fields=["first_name", "last_name", "email", "phone"])
        counts["users"] += 1
    for r in UrgentRequest.objects.exclude(contact_phone__startswith=SEEDED_CONTACT_PREFIX).order_by("pk"):
        first, last = _name(r.pk)
        r.contact_name = f"Dr. {first} {last}"
        r.contact_phone = _phone(r.pk)
        r.save(update_fields=["contact_name", "contact_phone"])
        counts["urgent"] += 1
    for a in AccessRequest.objects.order_by("pk"):
        if a.work_email.lower().endswith(SAFE_DOMAINS):  # seeded (core 0005) or already anonymised
            continue
        a.full_name = " ".join(_name(a.pk))
        a.work_email = f"access{a.pk}@example.com"
        a.work_phone = _phone(a.pk)
        a.save(update_fields=["full_name", "work_email", "work_phone"])
        counts["access"] += 1
    models = {"UrgentRequest": UrgentRequest, "HospitalRequest": HospitalRequest}
    for (model, code, field), value in JUNK_FIXES.items():
        counts["junk"] += models[model].objects.filter(code=code).exclude(**{field: value}).update(**{field: value})
    s, _ = CentreSettings.objects.get_or_create(pk=1)
    if not s.contact_phone or not s.contact_email:
        s.contact_phone = s.contact_phone or "0200000100"
        s.contact_email = s.contact_email or "centre@example.com"
        s.save(update_fields=["contact_phone", "contact_email"])
        counts["settings"] = 1
    return counts
