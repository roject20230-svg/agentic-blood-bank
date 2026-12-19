"""Data migration: keep the public demo synthetic (only when DEMO_MODE is on).

See apps/core/demo_privacy.py. Usernames, passwords and history are kept.
"""

from django.conf import settings
from django.db import migrations


def forwards(apps, schema_editor):
    if not getattr(settings, "DEMO_MODE", False):
        return
    from apps.core.demo_privacy import anonymise

    anonymise(
        apps.get_model("accounts", "User"),
        apps.get_model("donors", "Donor"),
        apps.get_model("blood_requests", "UrgentRequest"),
        apps.get_model("blood_requests", "HospitalRequest"),
        apps.get_model("core", "AccessRequest"),
        apps.get_model("core", "CentreSettings"),
    )


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0008_autonomous_agents"),
        ("accounts", "0004_account_lockout"),
        ("blood_requests", "0005_location"),
        ("donors", "0007_appointments_privacy"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
