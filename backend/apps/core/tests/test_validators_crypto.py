"""Tests for Egyptian ID/phone validators and national-ID encryption."""
from __future__ import annotations

from datetime import date

import pytest

from apps.core import crypto
from apps.core.validators import (
    age_on,
    birth_date_from_national_id,
    is_egyptian_mobile,
    normalize_egyptian_mobile,
    to_latin_digits,
)


@pytest.mark.parametrize(
    ("national_id", "expected"),
    [
        ("29901011234567", date(1999, 1, 1)),
        ("30512310123456", date(2005, 12, 31)),
        ("٢٩٩٠١٠١١٢٣٤٥٦٧", date(1999, 1, 1)),  # Arabic-Indic digits are accepted
        ("19901011234567", None),  # century digit must be 2 or 3
        ("29902301234567", None),  # 30 February does not exist
        ("2990101123456", None),  # 13 digits
    ],
)
def test_birth_date_from_national_id(national_id, expected):
    assert birth_date_from_national_id(national_id) == expected


def test_age_counts_whole_years():
    assert age_on(date(2000, 6, 15), date(2026, 6, 14)) == 25
    assert age_on(date(2000, 6, 15), date(2026, 6, 15)) == 26


@pytest.mark.parametrize("phone", ["01012345678", "+20 101 234 5678", "0020-1112345678", "٠١٥١٢٣٤٥٦٧٨"])
def test_valid_egyptian_mobiles(phone):
    assert is_egyptian_mobile(phone)


@pytest.mark.parametrize("phone", ["01312345678", "0101234567", "021234567", ""])
def test_invalid_egyptian_mobiles(phone):
    assert not is_egyptian_mobile(phone)


def test_normalize_mobile_and_digits():
    assert normalize_egyptian_mobile("+20 100 000 0001") == "01000000001"
    assert to_latin_digits("٠١٢") == "012"


def test_encrypt_roundtrip_and_hash_is_stable_but_not_the_value():
    token = crypto.encrypt("29901011234567")
    assert "29901011234567" not in token
    assert crypto.decrypt(token) == "29901011234567"
    assert crypto.lookup_hash("29901011234567") == crypto.lookup_hash("29901011234567")
    assert crypto.lookup_hash("29901011234567") != crypto.lookup_hash("29901011234568")
