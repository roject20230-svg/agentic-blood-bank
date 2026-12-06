"""Lab screening (S-40, S-41; FR-24): queue, results, inventory update, audit."""

from __future__ import annotations

from datetime import date

import pytest
from django.urls import reverse

from apps.core.models import AuditLog
from apps.donors.models import Donation
from apps.inventory.models import BloodUnit, ScreeningResult

pytestmark = pytest.mark.django_db

NEGATIVE = {m: "negative" for m in ScreeningResult.MARKERS}


def _form(**overrides):
    return {**NEGATIVE, "confirmed_group": "O-", "decision": "pass", "discard_reason": "", **overrides}


@pytest.fixture
def lab_client(auth_client):
    client, user = auth_client(role="lab")
    return client


@pytest.mark.parametrize(
    "name,args", [("dashboard-lab", []), ("lab-queue", []), ("lab-results", []), ("lab-unit", ["U-TEST-00001"])]
)
@pytest.mark.parametrize("role", ["staff", "donor", "requester"])
def test_other_roles_are_refused(auth_client, role, name, args):
    client, _ = auth_client(role=role)
    assert client.get(reverse(name, args=args)).status_code == 403


def test_wrong_role_cannot_record_results(auth_client, make_blood_unit):
    client, _ = auth_client(role="staff")
    unit = make_blood_unit("O-", status="quarantine")
    assert client.post(reverse("lab-screening", args=[unit.unit_number]), _form(), format="json").status_code == 403


def test_admin_can_use_the_lab(auth_client):
    client, _ = auth_client(role="admin")
    assert client.get(reverse("lab-queue")).status_code == 200


def test_queue_lists_only_untested_quarantine_units_short_groups_first(lab_client, make_blood_unit):
    # Plenty of A+ in stock, none of O- → O- is critical and comes first.
    for _ in range(40):
        make_blood_unit("A+")
    a_pos = make_blood_unit("A+", status="quarantine")
    o_neg = make_blood_unit("O-", status="quarantine")
    make_blood_unit("B+")  # available: not in the queue
    rows = lab_client.get(reverse("lab-queue")).json()["results"]
    assert [r["unit_number"] for r in rows] == [o_neg.unit_number, a_pos.unit_number]
    assert rows[0]["need"] == "critical"
    assert "donation" not in rows[0] and "donor" not in rows[0]


def test_queue_filters(lab_client, make_blood_unit):
    make_blood_unit("O-", status="quarantine")
    plasma = make_blood_unit("A+", component="plasma", status="quarantine")
    rows = lab_client.get(reverse("lab-queue"), {"component": "plasma"}).json()["results"]
    assert [r["unit_number"] for r in rows] == [plasma.unit_number]
    rows = lab_client.get(reverse("lab-queue"), {"blood_group": "O-"}).json()["results"]
    assert len(rows) == 1 and rows[0]["blood_group"] == "O-"
    assert lab_client.get(reverse("lab-queue"), {"search": "nothing"}).json()["count"] == 0


def test_pass_releases_the_unit_to_stock_and_is_audited(lab_client, make_blood_unit):
    unit = make_blood_unit("O-", status="quarantine")
    res = lab_client.post(reverse("lab-screening", args=[unit.unit_number]), _form(), format="json")
    assert res.status_code == 201
    assert res.json()["status"] == "available" and res.json()["screening"]["decision"] == "pass"
    unit.refresh_from_db()
    assert unit.status == BloodUnit.Status.AVAILABLE
    assert AuditLog.objects.filter(action="lab.screening_recorded").exists()
    assert AuditLog.objects.filter(action="unit.released").exists()


def test_discard_needs_a_reason_and_removes_the_unit(lab_client, make_blood_unit):
    unit = make_blood_unit("O-", status="quarantine")
    url = reverse("lab-screening", args=[unit.unit_number])
    bad = lab_client.post(url, _form(hbv="reactive", decision="discard"), format="json")
    assert bad.status_code == 400 and "discard_reason" in bad.json()["error"]["details"]["fields"]
    res = lab_client.post(
        url, _form(hbv="reactive", decision="discard", discard_reason="HBsAg reactive"), format="json"
    )
    assert res.status_code == 201
    unit.refresh_from_db()
    assert unit.status == BloodUnit.Status.DISCARDED and "HBsAg reactive" in unit.discard_reason
    assert res.json()["screening"]["reactive_markers"] == ["hbv"]


def test_a_reactive_unit_can_never_pass(lab_client, make_blood_unit):
    unit = make_blood_unit("O-", status="quarantine")
    res = lab_client.post(reverse("lab-screening", args=[unit.unit_number]), _form(hiv="reactive"), format="json")
    assert res.status_code == 400 and "decision" in res.json()["error"]["details"]["fields"]
    unit.refresh_from_db()
    assert unit.status == BloodUnit.Status.QUARANTINE


def test_results_are_recorded_once(lab_client, make_blood_unit):
    unit = make_blood_unit("O-", status="quarantine")
    url = reverse("lab-screening", args=[unit.unit_number])
    assert lab_client.post(url, _form(), format="json").status_code == 201
    again = lab_client.post(url, _form(), format="json")
    assert again.status_code == 409 and again.json()["error"]["code"] == "unit_not_in_quarantine"


def test_confirmed_group_corrects_the_unit_and_the_donor(lab_client, make_donor):
    from apps.inventory.services import InventoryService

    donor = make_donor(blood_group="")
    donation = Donation.objects.create(donor=donor, donated_on=date.today(), place_label="Centre")
    unit = InventoryService().create_for_donation(donation, blood_group="A+")
    res = lab_client.post(reverse("lab-screening", args=[unit.unit_number]), _form(confirmed_group="B+"), format="json")
    assert res.status_code == 201 and res.json()["blood_group"] == "B+"
    donor.refresh_from_db()
    assert donor.blood_group == "B+"
    assert AuditLog.objects.filter(action="donor.blood_group_confirmed").exists()


def test_unknown_unit_is_not_found(lab_client):
    assert lab_client.get(reverse("lab-unit", args=["U-NOPE"])).status_code == 404


def test_summary_and_recent_results(lab_client, make_blood_unit):
    make_blood_unit("O-", status="quarantine")
    tested = make_blood_unit("O-", status="quarantine")
    lab_client.post(reverse("lab-screening", args=[tested.unit_number]), _form(), format="json")
    body = lab_client.get(reverse("dashboard-lab")).json()
    assert body["waiting"] == 1 and body["tested_today"] == 1 and body["passed_today"] == 1
    results = lab_client.get(reverse("lab-results"), {"decision": "pass"}).json()["results"]
    assert [r["unit_number"] for r in results] == [tested.unit_number]
