"""Donor eligibility rules (S-02). Pure functions, no database.

Mirrors frontend/src/features/eligibility/logic.ts exactly (same thresholds,
same reason codes) so the website and the API always agree. Simplified public
guidance only: medical staff confirm eligibility on the day.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, timedelta

MIN_AGE = 18
MAX_AGE = 60
MIN_WEIGHT_KG = 50
DAYS_BETWEEN_DONATIONS = 90
DAYS_BETWEEN_DONATIONS_FEMALE = 120  # FR-59
DAYS_AFTER_ANTIBIOTICS = 7

RECENT_EVENTS = ("tattoo", "surgery", "pregnancy", "travel")
CONDITIONS = ("heart", "hepatitis", "hiv", "cancer", "bleeding")


@dataclass(frozen=True)
class EligibilityAnswers:
    """The anonymous questionnaire answers."""

    age: int
    weight_kg: float
    last_donation: date | None
    feels_well: bool
    antibiotics_last_7_days: bool
    recent: tuple[str, ...] = ()
    conditions: tuple[str, ...] = ()
    sex: str | None = None  # only asked when they donated before


@dataclass(frozen=True)
class EligibilityResult:
    """status: eligible | temporary | ineligible; reasons: codes the UI translates."""

    status: str
    reasons: list[str] = field(default_factory=list)
    next_eligible_date: date | None = None


def evaluate_eligibility(answers: EligibilityAnswers, today: date | None = None) -> EligibilityResult:
    """Decide whether someone may donate, and why not.

    Args:
        answers: questionnaire answers.
        today: injectable "now" for tests.

    Returns:
        The status, reason codes, and the next eligible date when every wait has a known end.
    """
    today = today or date.today()
    never: list[str] = []
    waits: list[tuple[str, date | None]] = []

    if answers.conditions:
        never.append("condition")
    if answers.age > MAX_AGE:
        never.append("overAge")
    if answers.age < MIN_AGE:
        waits.append(("underAge", None))
    if answers.weight_kg < MIN_WEIGHT_KG:
        waits.append(("underWeight", None))
    if answers.last_donation:
        days = DAYS_BETWEEN_DONATIONS_FEMALE if answers.sex == "female" else DAYS_BETWEEN_DONATIONS
        next_donation = answers.last_donation + timedelta(days=days)
        if next_donation > today:
            waits.append(("recentDonation", next_donation))
    if not answers.feels_well:
        waits.append(("notWell", None))
    if answers.antibiotics_last_7_days:
        waits.append(("antibiotics", today + timedelta(days=DAYS_AFTER_ANTIBIOTICS)))
    waits.extend((event, None) for event in answers.recent)

    if never:
        return EligibilityResult(status="ineligible", reasons=never)
    if not waits:
        return EligibilityResult(status="eligible")
    dates = [until for _, until in waits]
    latest = max(d for d in dates if d is not None) if all(d is not None for d in dates) else None
    return EligibilityResult(status="temporary", reasons=[reason for reason, _ in waits], next_eligible_date=latest)
