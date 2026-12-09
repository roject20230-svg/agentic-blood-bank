"""Assistant UX endpoints (FR-61): anonymous feedback and quick actions."""

from __future__ import annotations

import pytest
from django.urls import reverse

from apps.ai_agents.models import AssistantFeedback

pytestmark = pytest.mark.django_db


def test_feedback_is_stored_anonymously(api_client):
    body = {"helpful": False, "lang": "ar", "provider": "template", "refused": False, "question": "secret?"}
    res = api_client.post(reverse("assistant-feedback"), body, format="json")
    assert res.status_code == 201
    row = AssistantFeedback.objects.get()
    assert row.helpful is False and row.lang == "ar"
    # Only the vote is kept: no question or answer text, no user.
    assert {f.name for f in AssistantFeedback._meta.get_fields()} == {
        "id",
        "helpful",
        "lang",
        "provider",
        "refused",
        "created_at",
    }


def test_feedback_validates_input(api_client):
    assert api_client.post(reverse("assistant-feedback"), {"lang": "fr"}, format="json").status_code == 400


def test_blood_group_questions_offer_the_compatibility_quick_action(api_client):
    body = api_client.post(
        reverse("assistant"), {"question": "Who can give blood to A+?", "lang": "en"}, format="json"
    ).json()
    assert {"route": "compatibility"} in body["links"]


@pytest.mark.parametrize(
    "question,title",
    [
        ("Can I donate?", "Who can donate blood?"),
        ("هل يمكنني التبرع؟", "Who can donate blood?"),
        ("Nearest place to donate", "Where can I donate?"),
        ("أقرب مكان للتبرع", "Where can I donate?"),
        ("Who can donate to me?", "Blood groups: who can give to whom?"),
        ("من يمكنه التبرع لي؟", "Blood groups: who can give to whom?"),
        ("How often can I donate?", "How often can I donate?"),
        ("كم مرة أتبرع؟", "How often can I donate?"),
    ],
)
def test_the_suggested_questions_find_their_answer(question, title):
    """The four chips of the assistant panel (EN + AR) reach the right approved text."""
    from apps.ai_agents.assistant import retrieve, sections

    assert sections("en")[retrieve(question)[0]].title == title
