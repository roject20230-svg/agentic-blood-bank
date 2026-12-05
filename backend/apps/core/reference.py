"""Reference data shared by several apps: blood groups, governorates, bilingual fields.

Why it exists: the same small vocabularies are used by donors, places, stock
and requests; defining them once keeps API values identical to the frontend
(src/lib/reference/governorates.ts, design-system BLOOD_GROUPS).
"""
from __future__ import annotations

from typing import Any

from django.db import models


class BloodGroup(models.TextChoices):
    """The eight ABO/Rh groups, written the way the frontend sends them ("O-", not "O−")."""

    A_POS = "A+", "A+"
    A_NEG = "A-", "A-"
    B_POS = "B+", "B+"
    B_NEG = "B-", "B-"
    AB_POS = "AB+", "AB+"
    AB_NEG = "AB-", "AB-"
    O_POS = "O+", "O+"
    O_NEG = "O-", "O-"


# Egypt's 27 governorates: (slug used by the API, English name).
GOVERNORATES: tuple[tuple[str, str], ...] = (
    ("cairo", "Cairo"),
    ("giza", "Giza"),
    ("alexandria", "Alexandria"),
    ("qalyubia", "Qalyubia"),
    ("sharqia", "Sharqia"),
    ("dakahlia", "Dakahlia"),
    ("gharbia", "Gharbia"),
    ("monufia", "Monufia"),
    ("beheira", "Beheira"),
    ("kafr-el-sheikh", "Kafr El Sheikh"),
    ("damietta", "Damietta"),
    ("port-said", "Port Said"),
    ("ismailia", "Ismailia"),
    ("suez", "Suez"),
    ("north-sinai", "North Sinai"),
    ("south-sinai", "South Sinai"),
    ("faiyum", "Faiyum"),
    ("beni-suef", "Beni Suef"),
    ("minya", "Minya"),
    ("asyut", "Asyut"),
    ("sohag", "Sohag"),
    ("qena", "Qena"),
    ("luxor", "Luxor"),
    ("aswan", "Aswan"),
    ("red-sea", "Red Sea"),
    ("new-valley", "New Valley"),
    ("matrouh", "Matrouh"),
)


def localized(instance: Any, field: str) -> dict[str, str]:
    """Return `{"en": instance.<field>_en, "ar": instance.<field>_ar}` (the frontend's `Localized` shape)."""
    return {"en": getattr(instance, f"{field}_en"), "ar": getattr(instance, f"{field}_ar")}
