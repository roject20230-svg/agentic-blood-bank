"""Refine the centres' coordinates with OpenStreetMap Nominatim (free; no API key, no card).

    python manage.py geocode_centres            # updates apps/places/data/blood_centres_egypt.json
    python manage.py geocode_centres --all      # also retries centres already geocoded

Run by hand when the data file changes; the result is committed, so nothing is geocoded at
runtime. Nominatim's usage policy is respected: at most 1 request per second and a User-Agent.
For each centre it tries, in order: the named hospital/landmark in the address (searched
inside a box around the city), then the full address. Generic queries ("بنك الدم",
"مستشفى العام", "شارع الجمهورية") are never used: they could match another place in the same
city. A hit more than MAX_KM from the centre's city is ignored. Found -> coords_precision=
"geocoded" (with the query used); not found -> the city coordinates stay, "approximate_city".
"""

from __future__ import annotations

import json
import math
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from django.core.management.base import BaseCommand

DATA = Path(__file__).resolve().parents[2] / "data" / "blood_centres_egypt.json"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
#: Generic: identifies the tool, not a person (Nominatim requires a User-Agent).
USER_AGENT = "blood-centres-geocoder/1.0 (one-off batch, 1 request per second)"
MAX_KM = 60
LANDMARK = re.compile(r"(مستشفى|مستشفي|المعهد|مركز|كلية|ميدان)[^،,]*")


def distance_km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def search(query: str, near: tuple[float, float] | None = None) -> tuple[float, float] | None:
    """First Nominatim hit for `query`; with `near`, only inside a ~35 km box around that point."""
    params: dict[str, Any] = {"q": query, "format": "jsonv2", "countrycodes": "eg", "limit": 1, "accept-language": "ar"}
    if near:
        lat, lng = near
        params |= {"viewbox": f"{lng - 0.3},{lat + 0.3},{lng + 0.3},{lat - 0.3}", "bounded": 1}
    url = NOMINATIM + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})  # noqa: S310 - fixed https URL
    with urllib.request.urlopen(request, timeout=20) as response:  # noqa: S310
        rows = json.loads(response.read())
    time.sleep(1.1)  # usage policy: 1 request per second
    return (float(rows[0]["lat"]), float(rows[0]["lon"])) if rows else None


def queries(centre: dict[str, Any]) -> list[tuple[str, bool]]:
    """(query, search near the city only) pairs, most precise first."""
    city, gov, address = centre["city_ar"], centre["governorate_ar"], centre["address_ar"]
    out: list[tuple[str, bool]] = []
    for landmark in LANDMARK.finditer(address):
        text = re.sub(r"\s+(بجوار|أمام|خلف|داخل|بعد)\b.*", "", landmark.group(0)).strip()
        if specific(text):
            out += [(text, True), (f"{text}، {city}", False)]
    if address:
        first = re.split(r"[،,]", address)[0].strip()
        if specific(first):
            out.append((first, True))
        out.append((f"{address}، {city}، {gov}", False))
    return list(dict.fromkeys(out))


#: Words that name a kind of place, not a particular one ("General Hospital" exists in every city).
GENERIC = {"مستشفى", "مستشفي", "العام", "الجامعي", "المركز", "مركز", "شارع", "ميدان", "داخل", "بنك", "الدم"}


INSTITUTIONS = ("مستشفى", "مستشفي", "المعهد", "كلية")


def specific(text: str) -> bool:
    """A named place: an institution with its own name ("مستشفى قنا العام": a city's general
    hospital is unique), or a street/square with at least two real words (common names such as
    "شارع الجمهورية" exist in every city)."""
    words = [w for w in re.findall(r"[\w]+", text) if w not in GENERIC and not w.isdigit()]
    return len(words) >= (1 if text.startswith(INSTITUTIONS) else 2)


class Command(BaseCommand):
    help = "Geocode the blood centres with OpenStreetMap Nominatim (1 request/second)."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--all", action="store_true", help="Geocode again centres already geocoded.")

    def handle(self, *args: Any, **options: Any) -> None:
        data = json.loads(DATA.read_text(encoding="utf-8"))
        found = 0
        for centre in data["centres"]:
            city = (centre.get("city_lat", centre["lat"]), centre.get("city_lng", centre["lng"]))
            centre["city_lat"], centre["city_lng"] = city
            if centre.get("coords_precision") == "geocoded" and not options["all"]:
                found += 1
                self.stdout.write(f"{centre['id']}: geocoded (kept)")
                continue
            hit = None
            for query, near in queries(centre):
                point = search(query, city if near else None)
                if point and distance_km(point, city) <= MAX_KM:
                    hit = (point, query)
                    break
            if hit:
                (centre["lat"], centre["lng"]), centre["geocode_query"] = hit
                centre["lat"], centre["lng"] = round(centre["lat"], 6), round(centre["lng"], 6)
                centre["coords_precision"] = "geocoded"
                found += 1
            else:
                centre["lat"], centre["lng"] = city
                centre["coords_precision"] = "approximate_city"
                centre.pop("geocode_query", None)
            self.stdout.write(f"{centre['id']}: {centre['coords_precision']}")
        data["geocoded"] = (
            f"OpenStreetMap Nominatim; {found}/{len(data['centres'])} found within {MAX_KM} km of their city"
        )
        DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        self.stdout.write(self.style.SUCCESS(data["geocoded"]))
