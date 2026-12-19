"""Strong demo passwords from an environment variable, never from the repo (FR-01, security).

The five demo logins got the public password 123456 in migration 0002. Before the defence the
team sets `DEMO_PASSWORDS_JSON` on the API project in Vercel, for example
{"admin": "...", "staff": "...", "lab": "...", "hospital": "...", "donor": "..."},
and runs the "Migrate database" workflow. `apply_demo_passwords()` then hashes and stores them.

It runs in migration 0005 and after every POST /api/jobs/migrate/, so setting the variable later
still works. Without the variable nothing changes. Values are never logged or returned.
"""

from __future__ import annotations

import json
import logging
import os
from typing import Any

from django.contrib.auth.hashers import make_password

logger = logging.getLogger(__name__)

ENV_VAR = "DEMO_PASSWORDS_JSON"
DEMO_USERNAMES = ("donor", "staff", "lab", "hospital", "admin")


def apply_demo_passwords(User: Any) -> int:
    """Set the demo logins' passwords from DEMO_PASSWORDS_JSON. Returns how many were set."""
    raw = os.environ.get(ENV_VAR, "").strip()
    if not raw:
        return 0
    try:
        wanted = json.loads(raw)
    except ValueError:
        logger.warning("%s is not valid JSON; demo passwords were not changed.", ENV_VAR)
        return 0
    if not isinstance(wanted, dict):
        logger.warning("%s must be a JSON object; demo passwords were not changed.", ENV_VAR)
        return 0
    changed = 0
    for username in DEMO_USERNAMES:
        password = wanted.get(username)
        if not isinstance(password, str) or not password:
            continue
        # Only the team's shared demo accounts, never a real account with the same username.
        changed += User.objects.filter(username=username, is_demo_account=True).update(
            password=make_password(password)
        )
    return changed
