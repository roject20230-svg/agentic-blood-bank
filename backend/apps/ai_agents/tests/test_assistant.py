"""Website assistant (FR-61): retrieval in both languages, live public data, LLM and offline answers."""

from __future__ import annotations

import pytest
from django.urls import reverse

from apps.ai_agents import assistant, llm

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _no_llm(monkeypatch):
    """Tests never call a real LLM."""
    monkeypatch.setattr(llm, "complete", lambda *a, **k: None)


def test_knowledge_files_are_aligned():
    en, ar = assistant.sections("en"), assistant.sections("ar")
    assert len(en) == len(ar) >= 10
    assert all(s.body for s in en + ar)


@pytest.mark.parametrize(
    ("question", "title"),
    [
        ("How often can I donate?", "How often can I donate?"),
        ("كام يوم بين كل تبرع", "How often can I donate?"),
        ("Is the van real?", "How do I know a blood van is official?"),
        ("مريض محتاج دم ضروري", "A patient needs blood urgently. What do I do?"),
        ("Can I donate if I'm 17?", "Who can donate blood?"),
        ("هل التبرع بيوجع", "Is donating blood safe? Does it hurt?"),
    ],
)
def test_retrieval_finds_the_right_answer_in_both_languages(question, title):
    found = assistant.retrieve(question)
    assert found and assistant.sections("en")[found[0]].title == title


def test_offline_answer_uses_the_approved_text_and_links(api_client):
    res = api_client.post(reverse("assistant"), {"question": "فين أقرب عربية تبرع؟", "lang": "ar"}, format="json")
    assert res.status_code == 200
    body = res.json()
    assert body["provider"] == "template"
    assert "مركزنا الرئيسي" in body["answer"]
    assert {"route": "whereToDonate"} in body["links"]


def test_stock_question_reads_live_public_statuses(api_client, make_blood_unit):
    make_blood_unit("O-")  # 1 unit: critical
    body = api_client.post(reverse("assistant"), {"question": "Is O- needed now?", "lang": "en"}, format="json").json()
    assert "O- (critical)" in body["answer"]
    assert "receive red cells from: O-" in body["answer"]


def test_llm_answer_is_returned_when_available(api_client, monkeypatch):
    seen = {}

    def fake(system, user, **kwargs):
        seen["prompt"] = user
        return llm.LlmAnswer("Wait 90 days between donations.", "groq", "m")

    monkeypatch.setattr(llm, "complete", fake)
    body = api_client.post(reverse("assistant"), {"question": "how often can I donate"}, format="json").json()
    assert body == {
        "answer": "Wait 90 days between donations.",
        "sources": ["How often can I donate?"],
        "links": [{"route": "eligibility"}],
        "provider": "groq",
        "refused": False,
    }
    assert "90 days" in seen["prompt"]  # the approved text was given to the LLM


def test_unknown_question_gets_the_help_text(api_client):
    body = api_client.post(reverse("assistant"), {"question": "hello", "lang": "en"}, format="json").json()
    assert body["answer"].startswith("I can help with")


def test_question_is_validated(api_client):
    assert api_client.post(reverse("assistant"), {"question": ""}, format="json").status_code == 400
    assert api_client.post(reverse("assistant"), {"question": "x" * 401}, format="json").status_code == 400


def test_interval_answer_mentions_both_men_and_women():
    """FR-59: the approved answer gives 90 days for men and 120 days for women (EN + AR)."""
    from pathlib import Path

    kb = Path(__file__).resolve().parent.parent / "knowledge"
    assert "120 days" in (kb / "en.md").read_text(encoding="utf-8")
    assert "١٢٠ يومًا" in (kb / "ar.md").read_text(encoding="utf-8")
