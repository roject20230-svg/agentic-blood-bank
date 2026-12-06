"""Public home-page endpoints may be cached at the edge; personal ones never."""
from __future__ import annotations

import pytest
from django.core.management import call_command
from django.urls import reverse

pytestmark = pytest.mark.django_db

HEADER = "Vercel-CDN-Cache-Control"


@pytest.mark.parametrize("name", ["public-stats", "stock-needs", "places", "compatibility"])
def test_public_endpoints_are_edge_cached(api_client, name):
    call_command("seed", donors=3, verbosity=0)
    res = api_client.get(reverse(name))
    assert res.status_code == 200
    assert res[HEADER].startswith("max-age=")


def test_health_and_personal_endpoints_are_not_edge_cached(api_client):
    assert HEADER not in api_client.get(reverse("health"))
    assert HEADER not in api_client.get(reverse("dashboard-staff"))
