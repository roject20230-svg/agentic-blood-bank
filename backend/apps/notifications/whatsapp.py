"""WhatsApp through Meta's official Cloud API, on the FREE test number (docs/whatsapp.md).

What is free: Meta gives every developer a test number that sends to at most 5 phones verified
in the Meta dashboard, with no payment card. What is not free: messages a business starts to
real people. So this module sends ONLY to the team's own phones (WHATSAPP_TEST_NUMBERS). A donor
gets a WhatsApp message only if their phone is on that list; the others get email (sending.py).

Two message types:
- template ("hello_world", ready-made by Meta): can be sent any time;
- text (our own words): WhatsApp delivers it only within 24 hours after that phone wrote to
  the test number.
"""

from __future__ import annotations

import json
import logging
import urllib.error
import urllib.request
from typing import Any

from django.conf import settings

logger = logging.getLogger(__name__)

MAX_TEST_NUMBERS = 5
TIMEOUT_SECONDS = 8


def test_numbers() -> list[str]:
    """The team's phones in international digits ("201012345678")."""
    digits = ("".join(c for c in n if c.isdigit()) for n in settings.WHATSAPP_TEST_NUMBERS)
    return [n for n in digits if n][:MAX_TEST_NUMBERS]


def international(phone: str) -> str:
    """"01012345678" (how donors type it) -> "201012345678"."""
    digits = "".join(c for c in phone if c.isdigit())
    return f"2{digits}" if len(digits) == 11 and digits.startswith("01") else digits


def is_configured() -> bool:
    return bool(settings.WHATSAPP_TOKEN and settings.WHATSAPP_PHONE_NUMBER_ID and test_numbers())


def masked(number: str) -> str:
    return f"•••{number[-4:]}"


def status() -> dict[str, Any]:
    return {"configured": is_configured(), "numbers": [masked(n) for n in test_numbers()]}


def _post(to: str, message: dict[str, Any]) -> str:
    """Send one message. Returns "" when Meta accepted it, else a short error code."""
    url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
    body = json.dumps({"messaging_product": "whatsapp", "to": to, **message}).encode()
    request = urllib.request.Request(  # noqa: S310 - fixed https host
        url,
        data=body,
        headers={"Authorization": f"Bearer {settings.WHATSAPP_TOKEN}", "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS):  # noqa: S310
            return ""
    except urllib.error.HTTPError as exc:
        try:
            code = json.loads(exc.read())["error"]["code"]
        except (ValueError, KeyError, TypeError):
            code = exc.code
        logger.warning("WhatsApp to %s refused: %s", masked(to), code)
        return str(code)
    except OSError as exc:  # no network, timeout
        logger.warning("WhatsApp to %s failed: %s", masked(to), exc.__class__.__name__)
        return exc.__class__.__name__


def send_to_team(*, text: str | None = None) -> dict[str, Any]:
    """Send our text (or, without one, Meta's ready template) to the team's own phones only."""
    if not is_configured():
        return {**status(), "accepted": 0, "error": "not_configured"}
    message: dict[str, Any] = (
        {"type": "text", "text": {"body": text}}
        if text
        else {"type": "template", "template": {"name": "hello_world", "language": {"code": "en_US"}}}
    )
    errors = [_post(number, message) for number in test_numbers()]
    failed = [e for e in errors if e]
    return {**status(), "accepted": len(errors) - len(failed), "error": failed[0] if failed else ""}


def is_team_phone(phone: str) -> bool:
    return is_configured() and international(phone) in test_numbers()


def send_text(phone: str, text: str) -> str:
    """Our own words to ONE team phone. Returns "" when accepted, else an error code."""
    if not is_team_phone(phone):
        return "not_a_team_phone"
    return _post(international(phone), {"type": "text", "text": {"body": text}})
