"""Field-level encryption for sensitive identifiers (national ID, FR-07).

Why it exists: a national ID must be unique per donor but must never be stored
or shown in clear text. We keep two things:
  * `encrypt()` - reversible ciphertext (Fernet, AES-128-CBC + HMAC) for the rare
    authorised lookup;
  * `lookup_hash()` - a keyed HMAC-SHA256, used for the UNIQUE constraint and
    duplicate checks without decrypting. Keyed, so the small space of possible IDs
    cannot be brute-forced from a leaked database alone.

The key comes from FIELD_ENCRYPTION_KEY (a Fernet key). In DEBUG only, a key is
derived from SECRET_KEY so local setup needs no extra step.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
from functools import lru_cache

from cryptography.fernet import Fernet
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


@lru_cache(maxsize=1)
def _key() -> bytes:
    """The Fernet key (urlsafe base64, 32 bytes decoded)."""
    configured: str = getattr(settings, "FIELD_ENCRYPTION_KEY", "")
    if configured:
        return configured.encode()
    if settings.DEBUG:
        return base64.urlsafe_b64encode(hashlib.sha256(f"dev-field-key:{settings.SECRET_KEY}".encode()).digest())
    raise ImproperlyConfigured("FIELD_ENCRYPTION_KEY must be set in production.")


def encrypt(value: str) -> str:
    """Encrypt `value`; returns ASCII ciphertext safe for a text column."""
    return Fernet(_key()).encrypt(value.encode()).decode()


def decrypt(token: str) -> str:
    """Decrypt a value produced by `encrypt()`."""
    return Fernet(_key()).decrypt(token.encode()).decode()


def lookup_hash(value: str) -> str:
    """Deterministic keyed hash (hex) for uniqueness checks; never reversible."""
    return hmac.new(_key(), value.encode(), hashlib.sha256).hexdigest()
