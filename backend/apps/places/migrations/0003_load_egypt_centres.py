"""Load the real centres of all 27 governorates and the clearly marked demo vans and stock.

A data migration on purpose: production applies it through the existing
POST /api/jobs/migrate/ job (GitHub Actions), so nobody needs the database URL.
Idempotent (update_or_create); `manage.py seed` and run_daily() call the same code.
"""

from django.db import migrations
from django.utils import timezone


def load(apps, schema_editor):
    from apps.places import egypt

    centre = apps.get_model("places", "Centre")
    egypt.load_real_centres(centre)
    egypt.ensure_demo_vans(
        apps.get_model("places", "MobileUnit"), apps.get_model("places", "UnitVisit"), timezone.localdate()
    )
    egypt.ensure_demo_stock(centre, apps.get_model("places", "CentreStock"))


class Migration(migrations.Migration):
    dependencies = [("places", "0002_egypt_centres")]

    operations = [migrations.RunPython(load, migrations.RunPython.noop)]
