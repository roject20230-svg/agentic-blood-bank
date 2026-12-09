"""The places data migration loads the real centres and demo vans into every test database.
These tests check the selectors' rules on their own rows, so each one starts from empty tables."""

import pytest


@pytest.fixture(autouse=True)
def _empty_places(request, db):
    """Opt out with `pytestmark = pytest.mark.keep_places` (tests of the loaded data itself)."""
    if request.node.get_closest_marker("keep_places"):
        return
    from apps.places.models import Centre, CentreStock, MobileUnit, UnitVisit, VanReport

    VanReport.objects.all().delete()
    UnitVisit.objects.all().delete()
    MobileUnit.objects.all().delete()
    CentreStock.objects.all().delete()
    Centre.objects.all().delete()
