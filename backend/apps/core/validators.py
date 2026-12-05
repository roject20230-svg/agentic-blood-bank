"""Pure validators for Egyptian identity and contact data.

Why it exists: the API must enforce the same rules as the website forms
(frontend/src/lib/validation.ts), whatever client calls it.
"""
from __future__ import annotations

import re
from datetime import date

_ARABIC_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "01234567890123456789")
_NATIONAL_ID = re.compile(r"^[23]\d{13}$")
_MOBILE = re.compile(r"^01[0125]\d{8}$")

MIN_DONOR_AGE = 18
MAX_DONOR_AGE = 60


def to_latin_digits(value: str) -> str:
    """Convert Arabic-Indic digits (٠-٩, ۰-۹) to 0-9; users may type either."""
    return value.translate(_ARABIC_DIGITS)


def birth_date_from_national_id(national_id: str) -> date | None:
    """Read the birth date encoded in an Egyptian national ID (C YYMMDD GG SSSS K).

    The first digit is the century: 2 = 1900s, 3 = 2000s.

    Returns:
        The birth date, or None if the ID is malformed or the date impossible.
    """
    value = to_latin_digits(national_id).strip()
    if not _NATIONAL_ID.match(value):
        return None
    century = 1900 if value[0] == "2" else 2000
    try:
        return date(century + int(value[1:3]), int(value[3:5]), int(value[5:7]))
    except ValueError:
        return None


def age_on(birth: date, today: date | None = None) -> int:
    """Age in whole years on `today` (default: today)."""
    today = today or date.today()
    return today.year - birth.year - ((today.month, today.day) < (birth.month, birth.day))


def normalize_egyptian_mobile(value: str) -> str:
    """Canonical 11-digit mobile: Latin digits, no spaces/dashes, +20/0020 prefix → 0."""
    digits = re.sub(r"[\s-]", "", to_latin_digits(value))
    return re.sub(r"^(\+20|0020)", "0", digits)


def is_egyptian_mobile(value: str) -> bool:
    """True for 01[0125] + 8 digits after normalisation."""
    return bool(_MOBILE.match(normalize_egyptian_mobile(value)))
