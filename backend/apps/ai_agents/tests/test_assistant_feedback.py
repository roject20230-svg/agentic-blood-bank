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
