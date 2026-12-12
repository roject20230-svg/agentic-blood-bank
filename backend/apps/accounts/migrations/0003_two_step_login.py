"""FR-01b two-step login fields; the five demo logins are marked as the team's test accounts."""

from django.db import migrations, models

#: The team's shared demo logins (see accounts 0002): they skip the two-step login.
DEMO_USERNAMES = ("donor", "staff", "lab", "hospital", "admin")


def mark_demo_accounts(apps, schema_editor):
    apps.get_model("accounts", "User").objects.filter(username__in=DEMO_USERNAMES).update(is_demo_account=True)


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0002_simple_demo_passwords"),
    ]

    operations = [
        migrations.AddField(
            model_name="user",
            name="is_demo_account",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="user",
            name="mfa_enabled",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="user",
            name="mfa_last_step",
            field=models.BigIntegerField(default=0),
        ),
        migrations.AddField(
            model_name="user",
            name="mfa_secret",
            field=models.TextField(blank=True),
        ),
        migrations.RunPython(mark_demo_accounts, migrations.RunPython.noop),
    ]
