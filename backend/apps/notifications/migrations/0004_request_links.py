"""Old "New request HR-…" notifications opened the list only: point them at their request."""

import re

from django.db import migrations

CODE = re.compile(r"HR-\d{4}-\d{5}")


def add_codes(apps, schema_editor):
    model = apps.get_model("notifications", "Notification")
    rows = []
    for row in model.objects.filter(link="/dashboard/staff/requests").iterator():
        found = CODE.search(row.title_en)
        if found:
            row.link = f"/dashboard/staff/requests?code={found.group()}"
            rows.append(row)
    model.objects.bulk_update(rows, ["link"], batch_size=500)


class Migration(migrations.Migration):
    dependencies = [("notifications", "0003_live_agents")]
    operations = [migrations.RunPython(add_codes, migrations.RunPython.noop)]
