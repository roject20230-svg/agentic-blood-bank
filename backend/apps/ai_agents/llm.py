"""The ONE place that talks to a large language model (ai/README.md rule).

Provider-agnostic and free: Groq (free tier) → Gemini (free tier) → local Ollama.
`LLM_PROVIDER` picks the first one to try; the others are tried after it when they
have a key. When none answers, `complete()` returns None and every caller falls
back to its own written template, so the system never depends on an LLM.

Rules (CLAUDE.md, FR-60):
* only aggregate or synthetic data is sent (counts per blood group, public text);
  never names, phone numbers or national IDs;
* the LLM writes explanations and answers; it never decides who is contacted.

Standard library only (urllib), and no Django import: the daily agents in
ai/agents/ load this same file in GitHub Actions without installing Django.
"""

from __future__ import annotations

import json
import logging
import os
import urllib.error
import urllib.request
from dataclasses import dataclass

logger = logging.getLogger(__name__)

TIMEOUT_SECONDS = 25
PROVIDERS = ("groq", "gemini", "ollama")


@dataclass(frozen=True)
class LlmAnswer:
    text: str
    provider: str  # "groq" | "gemini" | "ollama"
    model: str


def _post(url: str, body: dict, headers: dict[str, str]) -> dict:
    request = urllib.request.Request(  # noqa: S310 - fixed https provider URLs below
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **headers},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:  # noqa: S310
        return json.loads(response.read())


def _groq(system: str, user: str, json_mode: bool) -> LlmAnswer | None:
    key = os.environ.get("GROQ_API_KEY", "")
    if not key:
        return None
    model = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
    body: dict = {
        "model": model,
        "temperature": 0.2,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    }
    if json_mode:
        body["response_format"] = {"type": "json_object"}
    data = _post("https://api.groq.com/openai/v1/chat/completions", body, {"Authorization": f"Bearer {key}"})
    return LlmAnswer(data["choices"][0]["message"]["content"], "groq", model)


#: Free-tier Gemini models, newest first: a retired model answers 404 and the next one is tried.
GEMINI_MODELS = ("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite")


def _gemini(system: str, user: str, json_mode: bool) -> LlmAnswer | None:
    key = os.environ.get("GEMINI_API_KEY", "")
    if not key:
        return None
    body: dict = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": [{"text": user}]}],
        "generationConfig": {"temperature": 0.2},
    }
    if json_mode:
        body["generationConfig"]["responseMimeType"] = "application/json"
    chosen = os.environ.get("GEMINI_MODEL", "")
    for model in ([chosen] if chosen else []) + [m for m in GEMINI_MODELS if m != chosen]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        try:
            data = _post(url, body, {"x-goog-api-key": key})
        except urllib.error.HTTPError as error:
            if error.code == 404:  # model retired or renamed: try the next one
                continue
            raise
        return LlmAnswer(data["candidates"][0]["content"]["parts"][0]["text"], "gemini", model)
    return None


def _ollama(system: str, user: str, json_mode: bool) -> LlmAnswer | None:
    base = os.environ.get("OLLAMA_BASE_URL", "")
    if not base:
        return None
    model = os.environ.get("OLLAMA_MODEL", "llama3.2")
    body: dict = {
        "model": model,
        "stream": False,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    }
    if json_mode:
        body["format"] = "json"
    data = _post(f"{base.rstrip('/')}/api/chat", body, {})
    return LlmAnswer(data["message"]["content"], "ollama", model)


_CALLS = {"groq": _groq, "gemini": _gemini, "ollama": _ollama}


def provider_order() -> list[str]:
    """LLM_PROVIDER first, then the others (each is skipped when it has no key/URL)."""
    first = os.environ.get("LLM_PROVIDER", "groq").strip().lower()
    return [first, *[p for p in PROVIDERS if p != first]] if first in PROVIDERS else list(PROVIDERS)


def complete(system: str, user: str, *, json_mode: bool = False) -> LlmAnswer | None:
    """Ask the first provider that answers. None when no provider is configured or all fail."""
    for name in provider_order():
        try:
            answer = _CALLS[name](system, user, json_mode)
        except (urllib.error.URLError, TimeoutError, KeyError, IndexError, ValueError, OSError) as error:
            logger.warning("LLM provider %s failed: %s", name, error)
            continue
        if answer and answer.text.strip():
            return answer
    return None


def complete_json(system: str, user: str) -> tuple[dict, LlmAnswer] | None:
    """Like complete(), but the answer must be a JSON object; anything else counts as no answer."""
    answer = complete(system, user, json_mode=True)
    if answer is None:
        return None
    text = answer.text.strip()
    if text.startswith("```"):  # some models wrap JSON in a code fence
        text = text.strip("`").removeprefix("json").strip()
    try:
        data = json.loads(text)
    except ValueError:
        logger.warning("LLM %s returned non-JSON text", answer.provider)
        return None
    return (data, answer) if isinstance(data, dict) else None
