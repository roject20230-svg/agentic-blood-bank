"""Data migration (DEMO_MODE only): repair names written by the first version of core 0009.

That version also renamed the seeded synthetic donors, giving every one of them (women too) a
male name. Here those rows get a varied name matching the donor's sex, then the corrected
anonymise() runs once more. See apps/core/demo_privacy.py.
"""

from django.conf import settings
from django.db import migrations


def forwards(apps, schema_editor):
    if not getattr(settings, "DEMO_MODE", False):
        return
    from apps.core.demo_privacy import anonymise, repair_names_from_0009

    User = apps.get_model("accounts", "User")
    Donor = apps.get_model("donors", "Donor")
    repair_names_from_0009(User, Donor)
    anonymise(
        User,
        Donor,
        apps.get_model("blood_requests", "UrgentRequest"),
        apps.get_model("blood_requests", "HospitalRequest"),
        apps.get_model("core", "AccessRequest"),
        apps.get_model("core", "CentreSettings"),
    )


class Migration(migrations.Migration):
    dependencies = [("core", "0009_anonymise_demo_personal_data")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
