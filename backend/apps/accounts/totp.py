"""Time-based one-time codes (TOTP, RFC 6238) for two-step login (FR-01b).

Why it exists: a password alone is not enough for people who can see blood stock, cases and
hospital requests. Team accounts also type a 6-digit code from an authenticator app
(Google Authenticator, Microsoft Authenticator…), which changes every 30 seconds.

Standard library only (hmac + sha1, as every authenticator app expects): free, no service,
works offline on the phone.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import struct
import time
import urllib.parse

DIGITS = 6
PERIOD = 30
#: Accept the previous and next 30-second window too (phone clocks drift a little).
WINDOW = 1
ISSUER = "Agentic Blood Bank"


def new_secret() -> str:
    """A random 160-bit secret, base32 (what authenticator apps expect)."""
    return base64.b32encode(secrets.token_bytes(20)).decode().rstrip("=")


def _code(secret: str, step: int) -> str:
    key = base64.b32decode(secret + "=" * (-len(secret) % 8))
    digest = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    number = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(number % 10**DIGITS).zfill(DIGITS)


def current_step(now: float | None = None) -> int:
    return int((time.time() if now is None else now) // PERIOD)


def code_at(secret: str, now: float | None = None) -> str:
    """The code an app shows at `now` (used by tests)."""
    return _code(secret, current_step(now))


def verify(secret: str, code: str, *, last_step: int = 0, now: float | None = None) -> int | None:
    """Check `code`; return the matching time step, or None.

    A step at or before `last_step` is refused, so a code that was already used (or seen over
    someone's shoulder) cannot be used a second time.
    """
    code = "".join(ch for ch in code if ch.isdigit())
    if len(code) != DIGITS:
        return None
    step = current_step(now)
    for candidate in range(step - WINDOW, step + WINDOW + 1):
        if candidate > last_step and hmac.compare_digest(_code(secret, candidate), code):
            return candidate
    return None


def otpauth_url(secret: str, account: str) -> str:
    """The link inside the QR code that authenticator apps scan."""
    label = urllib.parse.quote(f"{ISSUER}:{account}")
    query = urllib.parse.urlencode({"secret": secret, "issuer": ISSUER, "digits": DIGITS, "period": PERIOD})
    return f"otpauth://totp/{label}?{query}"
