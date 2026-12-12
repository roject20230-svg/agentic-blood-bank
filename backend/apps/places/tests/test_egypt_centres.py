"""Real centres in every governorate + clearly marked demo vans and stock (S-06, S-07)."""

from __future__ import annotations

import re
from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone

from apps.core.reference import GOVERNORATES
from apps.places import egypt
from apps.places.models import Centre, CentreStock, MobileUnit, UnitVisit

pytestmark = [pytest.mark.django_db, pytest.mark.keep_places]
ALL_GOVERNORATES = {slug for slug, _ in GOVERNORATES}


def test_data_file_has_28_nbts_and_5_red_crescent_centres_with_sources():
    centres = egypt.load_data()["centres"]
    types = [c["type"] for c in centres]
    assert types.count("regional_centre") == 28 and types.count("red_crescent_blood_bank") == 5
    assert all(c["source"].startswith("https://") and c["phone"] for c in centres)
    assert {egypt.SLUG_BY_LABEL[c["governorate_en"]] for c in centres} == ALL_GOVERNORATES
    assert {c["coords_precision"] for c in centres} <= {"geocoded", "approximate_city"}


def test_geocoded_centres_are_in_their_own_city():
    """A geocoded point must stay near its city (catches matches in another city, like the old
    Abbasiya point that had landed on a road in Giza). The farthest real one is Marsa Matrouh,
    km 7 on the Alam El Rum road (~11 km from the city point)."""
    import math

    def km(a: tuple[float, float], b: tuple[float, float]) -> float:
        lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
        h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
        return 6371 * 2 * math.asin(math.sqrt(h))

    centres = egypt.load_data()["centres"]
    geocoded = [c for c in centres if c["coords_precision"] == "geocoded"]
    assert len(geocoded) >= 26
    for c in geocoded:
        assert c["geocode_query"], c["id"]
        assert km((c["lat"], c["lng"]), (c["city_lat"], c["city_lng"])) < 12, c["id"]
    abbasiya = next(c for c in centres if c["id"] == "NBTS-02")
    assert 31.27 < abbasiya["lng"] < 31.30  # east of the Nile, in Abbasiya


def test_migration_loaded_real_centres_in_every_governorate():
    real = Centre.objects.exclude(type=Centre.Type.MAIN_CENTRE)
    assert real.count() == 33 and not real.filter(is_demo=True).exists()
    assert set(real.values_list("governorate", flat=True)) == ALL_GOVERNORATES
    # Opening hours are not published: they stay unknown ("Call to confirm the hours").
    assert not real.filter(opens__isnull=False).exists()


def test_two_to_four_demo_vans_per_governorate_with_a_14_day_schedule():
    today = timezone.localdate()
    for slug in ALL_GOVERNORATES:
        vans = MobileUnit.objects.filter(governorate=slug)
        assert 2 <= vans.count() <= 4, slug
        assert all(v.is_demo and re.fullmatch(r"BB-MU-\d{3}", v.code) for v in vans)
        visits = UnitVisit.objects.filter(unit__in=vans, date__gte=today)
        assert visits.exists() and all(v.date <= today + timedelta(days=13) for v in visits), slug
        assert all("(demo location)" in v.address_en for v in visits)


def test_loaders_are_idempotent():
    """Two runs on the same day change nothing (the migration may have run on another day,
    so the first call can add today's new 14th day: compare the second call to the first)."""

    def run():
        egypt.load_real_centres(Centre)
        egypt.ensure_demo_vans(MobileUnit, UnitVisit, timezone.localdate())
        egypt.ensure_demo_stock(Centre, CentreStock)
        return (
            Centre.objects.count(),
            MobileUnit.objects.count(),
            UnitVisit.objects.count(),
            CentreStock.objects.count(),
        )

    assert run() == run()


def test_places_api_shows_type_demo_flag_hours_and_free_maps_links(api_client):
    rows = api_client.get(reverse("places")).json()
    real = next(r for r in rows if r["type"] == "regional_centre" and r["coords_precision"] == "geocoded")
    assert real["is_demo"] is False and real["source_url"].startswith("https://") and real["phone"]
    assert real["opens"] == "" and real["closes"] == ""  # unknown: the site says "call to confirm"
    prefix = "https://www.google.com/maps/search/?api=1&query="
    lat, lng = real["maps_url"].removeprefix(prefix).split("%2C")
    # Compare as numbers: the link keeps 6 decimals ("29.913950"), the JSON drops trailing zeros.
    assert real["maps_url"].startswith(prefix) and (float(lat), float(lng)) == (float(real["lat"]), float(real["lng"]))
    rough = next(r for r in rows if r["coords_precision"] == "approximate_city")
    assert "google.com/maps/search/?api=1&query=" in rough["maps_url"] and "%2C" not in rough["maps_url"]
    van = next(r for r in rows if r["type"] == "mobile_van")
    assert van["is_demo"] is True and van["code"].startswith("BB-MU-")
    assert any(r["needs"] for r in rows if r["kind"] == "centre")  # demo stock levels
    assert set(r["governorate"] for r in rows) == ALL_GOVERNORATES


def test_new_demo_van_codes_verify_and_say_they_are_demo(api_client):
    van = MobileUnit.objects.filter(is_demo=True, governorate="aswan").first()
    body = api_client.get(reverse("mobile-unit-verify"), {"code": van.code}).json()
    assert body["status"] == "verified" and body["van"]["is_demo"] is True


def test_daily_job_keeps_the_demo_schedule_14_days_ahead():
    from apps.core.jobs import roll_demo_vans

    UnitVisit.objects.filter(unit__is_demo=True, date__gte=timezone.localdate() + timedelta(days=7)).delete()
    assert "new visit" in roll_demo_vans()
    assert UnitVisit.objects.filter(unit__is_demo=True, date__gte=timezone.localdate() + timedelta(days=10)).exists()


def test_places_list_is_gzipped_for_clients_that_accept_it(api_client):
    res = api_client.get(reverse("places"), HTTP_ACCEPT_ENCODING="gzip")
    assert res.status_code == 200 and res["Content-Encoding"] == "gzip"
