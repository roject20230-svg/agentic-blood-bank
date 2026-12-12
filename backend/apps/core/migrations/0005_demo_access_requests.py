"""Two synthetic team access requests waiting for verification, so the S-58 flow can be shown.

Only on a database that already has the demo hospitals; emails use the reserved example.com
domain. Nothing here is a real person.
"""

from django.db import migrations

DEMO = [
    {
        "code": "TR-2026-DEMO01",
        "full_name": "Hany Mostafa Saleh",
        "job_title": "Resident doctor, ICU",
        "role": "requester",
        "hospital": "kasr-alainy",
        "department": "ICU",
        "work_email": "hany.saleh@example.com",
        "work_phone": "0200000901",
        "licence_number": "123456",
    },
    {
        "code": "TR-2026-DEMO02",
        "full_name": "Mona Adel Fahmy",
        "job_title": "Lab technician",
        "role": "lab",
        "hospital": None,
        "department": "Screening lab",
        "work_email": "mona.fahmy@example.com",
        "work_phone": "0200000902",
        "licence_number": "",
    },
]


def create(apps, schema_editor):
    hospital = apps.get_model("blood_requests", "Hospital")
    request = apps.get_model("core", "AccessRequest")
    if not hospital.objects.filter(slug="kasr-alainy").exists() or request.objects.exists():
        return
    for row in DEMO:
        slug = row.pop("hospital")
        request.objects.create(**row, hospital=hospital.objects.get(slug=slug) if slug else None)
        row["hospital"] = slug


class Migration(migrations.Migration):
    dependencies = [("core", "0004_access_request"), ("blood_requests", "0004_hospital_phone")]

    operations = [migrations.RunPython(create, migrations.RunPython.noop)]
