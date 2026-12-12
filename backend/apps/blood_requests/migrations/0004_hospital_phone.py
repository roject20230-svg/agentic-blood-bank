"""FR-02b: each hospital's official phone, used to verify team access requests.

The live demo's hospitals get DEMO numbers (not the hospitals' real lines); in a real
deployment the admin enters each hospital's official switchboard number.
"""

from django.db import migrations, models

DEMO_PHONES = {
    "kasr-alainy": "0200000101",
    "ain-shams": "0200000102",
    "nasser-institute": "0200000103",
    "el-sahel": "0200000104",
    "national-cancer": "0200000105",
    "arish-general": "0200000106",
}


def demo_phones(apps, schema_editor):
    hospital = apps.get_model("blood_requests", "Hospital")
    for slug, phone in DEMO_PHONES.items():
        hospital.objects.filter(slug=slug, phone="").update(phone=phone)


class Migration(migrations.Migration):
    dependencies = [("blood_requests", "0003_urgent_hospital_confirmation")]

    operations = [
        migrations.AddField(model_name="hospital", name="phone", field=models.CharField(blank=True, max_length=20)),
        migrations.RunPython(demo_phones, migrations.RunPython.noop),
    ]
