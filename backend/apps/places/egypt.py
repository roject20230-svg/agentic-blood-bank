"""Blood donation places in all 27 governorates (S-06, S-07).

- REAL: 28 National Blood Transfusion Services centres (MoHP) + 5 Egyptian Red Crescent blood
  banks, from data/blood_centres_egypt.json (each with its public source link). Coordinates
  were refined with OpenStreetMap Nominatim: 26/33 sit on the building or on the landmark or
  street named in the address (`geocode_query`); the 7 not in OpenStreetMap stay at city level
  and are marked "approximate_city". Opening hours are not published, so
  the site says "Call to confirm the hours".
- DEMO (`is_demo=True`, shown with the "Demo data for testing only" badge everywhere):
  2–4 mobile vans per governorate at public venues with a 14-day schedule, and a stock level
  per blood group at every centre. Nothing here is real.

The functions take the model classes as arguments so the same code runs in the data migration
(historical models, via the existing POST /api/jobs/migrate/ job), the seed and run_daily().
All of them are idempotent.
"""

from __future__ import annotations

import json
import random
from datetime import date, time, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Any

DATA = Path(__file__).resolve().parent / "data" / "blood_centres_egypt.json"
TYPES = {"regional_centre": "regional_centre", "red_crescent_blood_bank": "red_crescent"}
#: How far ahead the demo vans are scheduled.
DEMO_DAYS = 14
BLOOD_GROUPS = ("O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-")

#: slug -> (English label, capital EN, capital AR, lat, lng) for the 27 governorates.
GOVERNORATE_CAPITALS: dict[str, tuple[str, str, str, float, float]] = {
    "cairo": ("Cairo", "Cairo", "القاهرة", 30.0444, 31.2357),
    "giza": ("Giza", "Giza", "الجيزة", 30.0131, 31.2089),
    "alexandria": ("Alexandria", "Alexandria", "الإسكندرية", 31.2001, 29.9187),
    "qalyubia": ("Qalyubia", "Banha", "بنها", 30.4659, 31.1848),
    "sharqia": ("Sharqia", "Zagazig", "الزقازيق", 30.5877, 31.5020),
    "dakahlia": ("Dakahlia", "Mansoura", "المنصورة", 31.0409, 31.3785),
    "gharbia": ("Gharbia", "Tanta", "طنطا", 30.7865, 31.0004),
    "monufia": ("Monufia", "Shibin El Kom", "شبين الكوم", 30.5503, 31.0106),
    "beheira": ("Beheira", "Damanhur", "دمنهور", 31.0341, 30.4682),
    "kafr-el-sheikh": ("Kafr El Sheikh", "Kafr El Sheikh", "كفر الشيخ", 31.1107, 30.9388),
    "damietta": ("Damietta", "Damietta", "دمياط", 31.4165, 31.8133),
    "port-said": ("Port Said", "Port Said", "بورسعيد", 31.2653, 32.3019),
    "ismailia": ("Ismailia", "Ismailia", "الإسماعيلية", 30.5965, 32.2715),
    "suez": ("Suez", "Suez", "السويس", 29.9668, 32.5498),
    "north-sinai": ("North Sinai", "Arish", "العريش", 31.1316, 33.7984),
    "south-sinai": ("South Sinai", "El Tor", "الطور", 28.2414, 33.6222),
    "faiyum": ("Faiyum", "Faiyum", "الفيوم", 29.3084, 30.8428),
    "beni-suef": ("Beni Suef", "Beni Suef", "بني سويف", 29.0661, 31.0994),
    "minya": ("Minya", "Minya", "المنيا", 28.0871, 30.7618),
    "asyut": ("Asyut", "Asyut", "أسيوط", 27.1783, 31.1859),
    "sohag": ("Sohag", "Sohag", "سوهاج", 26.5591, 31.6957),
    "qena": ("Qena", "Qena", "قنا", 26.1551, 32.7160),
    "luxor": ("Luxor", "Luxor", "الأقصر", 25.6872, 32.6396),
    "aswan": ("Aswan", "Aswan", "أسوان", 24.0889, 32.8998),
    "red-sea": ("Red Sea", "Hurghada", "الغردقة", 27.2579, 33.8116),
    "new-valley": ("New Valley", "Kharga", "الخارجة", 25.4390, 30.5586),
    "matrouh": ("Matrouh", "Marsa Matrouh", "مرسى مطروح", 31.3543, 27.2373),
}
SLUG_BY_LABEL = {label: slug for slug, (label, *_rest) in GOVERNORATE_CAPITALS.items()}

#: Public venues where a demo van parks (generic on purpose: no real institution is named).
VENUES = (
    ("University campus, main gate", "البوابة الرئيسية للحرم الجامعي"),
    ("Youth centre", "مركز الشباب"),
    ("Main square", "الميدان الرئيسي"),
    ("Sports club", "النادي الرياضي"),
)
LEADERS = (
    ("Dr. Amira Saleh", "د. أميرة صالح"), ("Dr. Hossam Fathy", "د. حسام فتحي"), ("Dr. Rana Adel", "د. رنا عادل"),
    ("Dr. Tamer Nabil", "د. تامر نبيل"), ("Dr. Noha Samir", "د. نهى سمير"), ("Dr. Karim Farouk", "د. كريم فاروق"),
)  # fmt: skip
PLATE_LETTERS = "أبجدرسصطعفقلمنهوي"
#: First code of the generated demo vans (BB-MU-001 … BB-MU-099 are the original seeded vans).
FIRST_DEMO_CODE = 101


def load_data() -> dict[str, Any]:
    return json.loads(DATA.read_text(encoding="utf-8"))


def load_real_centres(centre_model: Any) -> int:
    """Create or update the 33 real centres from the data file. Returns how many."""
    data = load_data()
    for row in data["centres"]:
        slug = SLUG_BY_LABEL[row["governorate_en"]]
        label = GOVERNORATE_CAPITALS[slug][0]
        address_ar = "، ".join(part for part in (row["address_ar"], row["city_ar"], row["governorate_ar"]) if part)
        centre_model.objects.update_or_create(
            external_id=row["id"],
            defaults={
                "type": TYPES[row["type"]],
                "name_en": row["name_en"][:120],
                "name_ar": row["name_ar"][:120],
                # The sources publish Arabic addresses only: English shows the governorate.
                "address_en": f"{label} governorate",
                "address_ar": address_ar[:200],
                "governorate": slug,
                "latitude": Decimal(str(row["lat"])).quantize(Decimal("0.000001")),
                "longitude": Decimal(str(row["lng"])).quantize(Decimal("0.000001")),
                "opens": None,
                "closes": None,
                "phone": row.get("phone", "")[:20],
                "source_url": row.get("source", ""),
                "is_demo": False,
                "coords_precision": row.get("coords_precision", "approximate_city"),
                "is_active": True,
            },
        )
    return len(data["centres"])


def ensure_demo_vans(unit_model: Any, visit_model: Any, today: date) -> tuple[int, int]:
    """2–4 demo vans per governorate, each scheduled at public venues for the next DEMO_DAYS days.

    Deterministic (fixed random seed per governorate), so running it again gives the same
    vans and only adds the days that are missing. Returns (vans, visits written).
    """
    code = FIRST_DEMO_CODE
    vans = visits = 0
    for index, (slug, (_label, city_en, city_ar, lat, lng)) in enumerate(GOVERNORATE_CAPITALS.items()):
        rng = random.Random(f"demo-vans-{slug}")  # noqa: S311 - synthetic demo data, not security
        for van_no in range(rng.randint(2, 4)):
            leader = LEADERS[(index + van_no) % len(LEADERS)]
            plate = f"{rng.randint(1000, 9999)} {' '.join(rng.sample(PLATE_LETTERS, 3))}"
            unit, _ = unit_model.objects.update_or_create(
                code=f"BB-MU-{code:03d}",
                defaults={
                    "plate": plate,
                    "team_leader_en": leader[0],
                    "team_leader_ar": leader[1],
                    "registration_valid_until": today + timedelta(days=365),
                    "is_active": True,
                    "is_demo": True,
                    "governorate": slug,
                },
            )
            code += 1
            vans += 1
            for day_offset in range(DEMO_DAYS):
                # Each van works about every other day, on a different day pattern per van.
                if (day_offset + van_no + index) % 2:
                    continue
                day = today + timedelta(days=day_offset)
                venue_en, venue_ar = VENUES[(day.toordinal() + van_no) % len(VENUES)]
                spot = random.Random(f"{slug}-{van_no}-{venue_en}")  # noqa: S311 - same spot per venue
                early = (day.toordinal() + van_no) % 2 == 0
                _visit, created = visit_model.objects.update_or_create(
                    unit=unit,
                    date=day,
                    defaults={
                        "name_en": f"{venue_en} – {city_en}",
                        "name_ar": f"{venue_ar} – {city_ar}",
                        "address_en": f"{venue_en}, {city_en} (demo location)",
                        "address_ar": f"{venue_ar}، {city_ar} (موقع تجريبي)",
                        "governorate": slug,
                        "latitude": Decimal(str(round(lat + spot.uniform(-0.03, 0.03), 6))),
                        "longitude": Decimal(str(round(lng + spot.uniform(-0.03, 0.03), 6))),
                        "opens": time(9) if early else time(13),
                        "closes": time(15) if early else time(20),
                    },
                )
                visits += int(created)
    return vans, visits


def ensure_demo_stock(centre_model: Any, stock_model: Any) -> int:
    """A demo stock level per blood group at every active centre (deterministic). Returns rows."""
    rows = 0
    for centre in centre_model.objects.filter(is_active=True):
        rng = random.Random(f"demo-stock-{centre.external_id or centre.pk}")  # noqa: S311 - demo data
        for group in BLOOD_GROUPS:
            level = rng.choices(["ok", "low", "critical"], weights=[6, 3, 1])[0]
            stock_model.objects.update_or_create(
                centre=centre, blood_group=group, defaults={"level": level, "is_demo": True}
            )
            rows += 1
    return rows
