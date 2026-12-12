"""Reload the real centres after their coordinates were refined (2026-12-12).

26/33 centres now sit on their building or on the landmark/street named in their address
(OpenStreetMap Nominatim); the Abbasiya centre is moved from a wrong match in Giza back to
Abbasiya. Same idempotent loader as 0003 (update_or_create by external_id), applied in
production by the existing POST /api/jobs/migrate/ job, so nobody needs the database URL.
"""

from django.db import migrations


def reload_centres(apps, schema_editor):
    from apps.places import egypt

    egypt.load_real_centres(apps.get_model("places", "Centre"))


class Migration(migrations.Migration):
    dependencies = [("places", "0003_load_egypt_centres")]

    operations = [migrations.RunPython(reload_centres, migrations.RunPython.noop)]
