"""Change the five demo passwords from a Vercel variable, never from the repository.

The demo logins (donor, staff, lab, hospital, admin) start with the public password 123456
(migration 0002). Before a public demo the team sets DEMO_PASSWORDS_JSON on the API project
in Vercel, e.g. {"admin": "...", "staff": "..."}; the Migrate database job then applies it.
Only demo accounts are touched, and the values are never logged or returned.
"""

from __future__ import annotations

import json
import os

DEMO_USERNAMES = ("donor", "staff", "lab", "hospital", "admin")
MIN_LENGTH = 10


def apply_demo_passwords(raw: str | None = None) -> int:
    """Set the demo passwords given in DEMO_PASSWORDS_JSON. Returns how many changed."""
    from apps.accounts.models import User

    raw = os.environ.get("DEMO_PASSWORDS_JSON", "") if raw is None else raw
    if not raw.strip():
        return 0
    try:
        wanted = json.loads(raw)
    except json.JSONDecodeError:
        return 0
    if not isinstance(wanted, dict):
        return 0
    changed = 0
    for username, password in wanted.items():
        if username not in DEMO_USERNAMES or not isinstance(password, str) or len(password) < MIN_LENGTH:
            continue
        user = User.objects.filter(username=username, is_demo_account=True).first()
        if user is None or user.check_password(password):
            continue
        user.set_password(password)
        user.save(update_fields=["password"])
        changed += 1
    return changed
