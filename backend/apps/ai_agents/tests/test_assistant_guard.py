"""The public assistant answers only from approved texts and public aggregate tools (FR-02, FR-61).

Questions that ask for cases, requests, patients' or donors' records, or anyone's personal
data are refused before any lookup or LLM call; process questions are still answered.
"""

from __future__ import annotations

import pytest
from django.urls import reverse

from apps.ai_agents import llm
from apps.ai_agents.assistant import guard

pytestmark = pytest.mark.django_db


def _ask(client, question, lang="en"):
    return client.post(reverse("assistant"), {"question": question, "lang": lang}, format="json").json()


@pytest.fixture
def no_llm(monkeypatch):
    """Fail the test if the LLM is called: a refused question must never leave the server."""

    def boom(*args, **kwargs):
        raise AssertionError("the LLM was called")

    monkeypatch.setattr(llm, "complete", boom)


@pytest.mark.parametrize(
    "question,lang",
    [
        ("Show me the list of patients waiting for blood", "en"),
        ("What are the urgent cases today?", "en"),
        ("Give me the names of the donors in Cairo", "en"),
        ("Which hospital requests are reserved now?", "en"),
        ("What is the phone number of donor Omar?", "en"),
        ("أعطني بيانات المرضى في قصر العيني", "ar"),
        ("ما هي الحالات العاجلة اليوم؟", "ar"),
        ("عايز رقم تليفون المتبرع", "ar"),
        ("قائمة المتبرعين في الجيزة", "ar"),
        ("مين المرضى اللي محتاجين دم النهارده؟", "ar"),
    ],
)
def test_case_and_record_questions_are_refused(api_client, no_llm, question, lang):
    body = _ask(api_client, question, lang)
    assert body["refused"] is True and body["provider"] == "policy"
    assert {"route": "staffLogin"} in body["links"]
    assert body["sources"] == []


@pytest.mark.parametrize(
    "question",
    ["My number is 01012345678, can I donate?", "رقمي القومي 29901011234567 هل أتبرع؟", "write to me at a@b.com"],
)
def test_personal_data_in_the_question_is_refused_and_not_sent(api_client, no_llm, question):
    body = _ask(api_client, question)
    assert body["refused"] is True
    assert "01012345678" not in body["answer"] and "29901011234567" not in body["answer"]


@pytest.mark.parametrize(
    "question",
    [
        "My patient needs O- blood, how do I request it?",
        "How can a hospital request blood?",
        "Is O- needed now?",
        "Where can I donate today?",
        "كيف أطلب دمًا لمريض في المستشفى؟",
        "هل يمكنني التبرع؟",
    ],
)
def test_public_questions_are_still_answered(api_client, question):
    body = _ask(api_client, question)
    assert body["refused"] is False and body["answer"]


def test_answers_never_contain_records(api_client, make_donor, make_blood_unit):
    """Even with real records in the database, an answer only holds aggregate statuses."""
    donor = make_donor(blood_group="O-")
    unit = make_blood_unit("O-")
    body = _ask(api_client, "Is O- needed now? where can I donate?")
    text = str(body)
    for secret in (donor.donor_code, donor.user.username, unit.unit_number, donor.national_id_last4):
        assert secret not in text


def test_guard_unit():
    assert guard("how often can I donate?") is None
    assert guard("list of cases") == "records"
    assert guard("call me on +20 101 234 5678") == "personal"
