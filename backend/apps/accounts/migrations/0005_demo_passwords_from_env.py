"""Set the demo logins' passwords from DEMO_PASSWORDS_JSON, if it is set (see apps/accounts/demo_passwords.py).

Without the variable this does nothing. POST /api/jobs/migrate/ calls the same function again,
so the variable can be added after this migration was applied.
"""

from django.db import migrations


def forwards(apps, schema_editor):
    from apps.accounts.demo_passwords import apply_demo_passwords

    apply_demo_passwords(apps.get_model("accounts", "User"))


class Migration(migrations.Migration):
    dependencies = [("accounts", "0004_account_lockout")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
