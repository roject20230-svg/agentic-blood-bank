"""Unit tests for the eligibility rules (S-02). Mirrors the frontend Vitest suite."""
from __future__ import annotations

from datetime import date

import pytest

from apps.donors.eligibility import EligibilityAnswers, evaluate_eligibility

TODAY = date(2026, 12, 5)


def answers(**overrides):
    base = {
        "age": 30,
        "weight_kg": 70,
        "last_donation": None,
        "feels_well": True,
        "antibiotics_last_7_days": False,
        "recent": (),
        "conditions": (),
    }
    return EligibilityAnswers(**{**base, **overrides})


def test_healthy_adult_is_eligible():
    result = evaluate_eligibility(answers(), TODAY)
    assert (result.status, result.reasons, result.next_eligible_date) == ("eligible", [], None)


def test_recent_donation_gives_a_date_90_days_later():
    result = evaluate_eligibility(answers(last_donation=date(2026, 11, 5)), TODAY)
    assert result.status == "temporary"
    assert result.reasons == ["recentDonation"]
    assert result.next_eligible_date == date(2027, 2, 3)


def test_women_wait_120_days_fr59():
    result = evaluate_eligibility(answers(last_donation=date(2026, 11, 5), sex="female"), TODAY)
    assert result.next_eligible_date == date(2027, 3, 5)


def test_donation_exactly_90_days_ago_is_fine():
    assert evaluate_eligibility(answers(last_donation=date(2026, 9, 6)), TODAY).status == "eligible"


def test_latest_known_date_wins_when_all_waits_are_dated():
    result = evaluate_eligibility(answers(last_donation=date(2026, 12, 1), antibiotics_last_7_days=True), TODAY)
    assert result.next_eligible_date == date(2027, 3, 1)


def test_no_date_when_a_wait_has_no_known_end():
    result = evaluate_eligibility(answers(antibiotics_last_7_days=True, recent=("tattoo",)), TODAY)
    assert result.status == "temporary"
    assert result.reasons == ["antibiotics", "tattoo"]
    assert result.next_eligible_date is None


@pytest.mark.parametrize(
    ("overrides", "reason"),
    [
        ({"age": 17}, "underAge"),
        ({"weight_kg": 49}, "underWeight"),
        ({"feels_well": False}, "notWell"),
        ({"recent": ("pregnancy",)}, "pregnancy"),
    ],
)
def test_temporary_reasons(overrides, reason):
    result = evaluate_eligibility(answers(**overrides), TODAY)
    assert result.status == "temporary"
    assert reason in result.reasons


def test_conditions_and_age_over_60_mean_ineligible_and_win_over_waits():
    result = evaluate_eligibility(answers(age=61, conditions=("hepatitis",), feels_well=False), TODAY)
    assert result.status == "ineligible"
    assert result.reasons == ["condition", "overAge"]
