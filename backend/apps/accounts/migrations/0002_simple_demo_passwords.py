"""Simple demo passwords for the five demo logins, chosen by the team for the discussion demo.

donor, staff, lab, hospital and admin get the password 123456 (only if those accounts exist;
real accounts are never touched). The live site holds synthetic data only (DEMO_MODE=True).
Production applies this through the existing POST /api/jobs/migrate/ job.
To go back to strong passwords: `manage.py seed --demo-users --passwords-file <private file>`.
"""

from django.contrib.auth.hashers import make_password
from django.db import migrations

DEMO_USERNAMES = ("donor", "staff", "lab", "hospital", "admin")
DEMO_SIMPLE_PASSWORD = "123456"  # noqa: S105 - public demo password chosen by the team


def set_simple_passwords(apps, schema_editor):
    user_model = apps.get_model("accounts", "User")
    user_model.objects.filter(username__in=DEMO_USERNAMES).update(password=make_password(DEMO_SIMPLE_PASSWORD))


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [migrations.RunPython(set_simple_passwords, migrations.RunPython.noop)]
