"""Replace real personal data on the demo database with synthetic values (CLAUDE.md, DEMO_MODE).

    python manage.py anonymise_demo          # only when DEMO_MODE is on
    python manage.py anonymise_demo --force  # e.g. on a local copy

The same code runs once automatically as data migration core 0009. See apps/core/demo_privacy.py.
"""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.accounts.models import User
from apps.blood_requests.models import HospitalRequest, UrgentRequest
from apps.core.demo_privacy import anonymise
from apps.core.models import AccessRequest, CentreSettings
from apps.donors.models import Donor


class Command(BaseCommand):
    help = "Replace real names, e-mails and phones on the demo database with synthetic ones."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--force", action="store_true", help="Run even when DEMO_MODE is off.")

    def handle(self, *args: Any, **options: Any) -> None:
        if not settings.DEMO_MODE and not options["force"]:
            raise CommandError("DEMO_MODE is off: this would rewrite real accounts. Use --force on a copy.")
        with transaction.atomic():
            counts = anonymise(User, Donor, UrgentRequest, HospitalRequest, AccessRequest, CentreSettings)
        self.stdout.write(self.style.SUCCESS(f"Anonymised: {counts}"))
