"""llm.py: provider order and the no-LLM path (every caller then uses its template)."""

from __future__ import annotations

from apps.ai_agents import llm

KEYS = ("GROQ_API_KEY", "GEMINI_API_KEY", "OLLAMA_BASE_URL")


def test_provider_order_starts_with_llm_provider(monkeypatch):
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    assert llm.provider_order() == ["gemini", "groq", "ollama"]
    monkeypatch.setenv("LLM_PROVIDER", "unknown")
    assert llm.provider_order() == ["groq", "gemini", "ollama"]


def test_no_key_means_no_answer(monkeypatch):
    for name in KEYS:
        monkeypatch.delenv(name, raising=False)
    assert llm.complete("system", "user") is None
    assert llm.complete_json("system", "user") is None


def test_a_failing_provider_falls_through_to_the_next(monkeypatch):
    def broken(*args):
        raise OSError("down")

    monkeypatch.setitem(llm._CALLS, "groq", broken)
    monkeypatch.setitem(llm._CALLS, "gemini", lambda *a: llm.LlmAnswer('{"en": "hi", "ar": "أهلًا"}', "gemini", "m"))
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    data, answer = llm.complete_json("s", "u")
    assert data == {"en": "hi", "ar": "أهلًا"} and answer.provider == "gemini"


def test_gemini_skips_a_retired_model(monkeypatch):
    import urllib.error

    tried = []

    def fake_post(url, body, headers):
        tried.append(url.split("/models/")[1].split(":")[0])
        if len(tried) == 1:
            raise urllib.error.HTTPError(url, 404, "Not Found", None, None)
        return {"candidates": [{"content": {"parts": [{"text": "ok"}]}}]}

    monkeypatch.setenv("GEMINI_API_KEY", "test")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    monkeypatch.setattr(llm, "_post", fake_post)
    answer = llm._gemini("s", "u", False)
    assert answer.text == "ok" and answer.model == llm.GEMINI_MODELS[1]
    assert tried == list(llm.GEMINI_MODELS[:2])
