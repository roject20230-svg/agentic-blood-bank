"""Free WhatsApp test number: only the team's own phones, never a donor."""

from __future__ import annotations

import io
import json
import urllib.error

import pytest
from django.urls import reverse

from apps.notifications import whatsapp
from apps.notifications.models import OutboundMessage
from apps.notifications.sending import MessageSender

pytestmark = pytest.mark.django_db


@pytest.fixture
def connected(settings, monkeypatch):
    settings.WHATSAPP_TOKEN, settings.WHATSAPP_PHONE_NUMBER_ID = "secret-token", "123"
    settings.WHATSAPP_TEST_NUMBERS = ["+20 101 234 5678", "201112345678"]
    sent: list[dict] = []

    def fake(request, timeout):
        sent.append({"url": request.full_url, **json.loads(request.data)})
        return io.BytesIO(b"{}")

    monkeypatch.setattr(whatsapp.urllib.request, "urlopen", fake)
    return sent


def test_without_setup_nothing_is_sent(auth_client):
    client, _ = auth_client(role="admin")
    body = client.post(reverse("admin-whatsapp")).json()
    assert body == {"configured": False, "numbers": [], "accepted": 0, "error": "not_configured"}


def test_template_goes_to_the_team_phones_only(auth_client, connected):
    client, _ = auth_client(role="admin")
    body = client.post(reverse("admin-whatsapp")).json()
    assert body["accepted"] == 2 and body["numbers"] == ["•••5678", "•••5678"]
    assert [m["to"] for m in connected] == ["201012345678", "201112345678"]
    assert connected[0]["template"]["name"] == "hello_world"
    assert "secret-token" not in json.dumps(body)


def test_admins_only(auth_client, connected):
    client, _ = auth_client(role="staff")
    assert client.post(reverse("admin-whatsapp")).status_code == 403
    assert not connected


def test_a_refusal_is_reported_with_metas_code(connected, monkeypatch):
    def refuse(request, timeout):
        raise urllib.error.HTTPError(request.full_url, 400, "bad", {}, io.BytesIO(b'{"error": {"code": 131030}}'))

    monkeypatch.setattr(whatsapp.urllib.request, "urlopen", refuse)
    result = whatsapp.send_to_team(text="x")
    assert result["accepted"] == 0 and result["error"] == "131030"


@pytest.mark.parametrize("demo", [True, False])
def test_other_donors_never_get_it(settings, connected, make_donor, demo):
    settings.DEMO_MODE = demo
    OutboundMessage.objects.create(donor=make_donor("O+"), channel="whatsapp", body="hi")
    MessageSender().run()
    assert not connected


def test_the_demo_message_reaches_the_team(settings, auth_client, connected, make_blood_unit, make_donor):
    settings.DEMO_MODE = True
    for _ in range(12):
        make_blood_unit("O+")
    make_donor("O+")
    client, _ = auth_client(role="admin")
    assert client.post(reverse("demo-show-whatsapp")).status_code == 409  # not running yet
    client.post(reverse("demo-show"), {"blood_group": "O+"}, format="json")
    assert client.post(reverse("demo-show-whatsapp")).json()["accepted"] == 2
    assert "O+" in connected[0]["text"]["body"]


def test_a_team_member_registered_as_a_donor_gets_the_real_message(settings, connected, make_donor):
    settings.DEMO_MODE = True
    donor = make_donor("O+")
    donor.user.phone = "01012345678"
    donor.user.save()
    message = OutboundMessage.objects.create(donor=donor, channel="whatsapp", body="hi")
    assert MessageSender().run()["sent"] == 1
    assert [m["to"] for m in connected] == ["201012345678"]
    message.refresh_from_db()
    assert message.status == "sent"


def test_whatsapp_switched_off_by_the_donor_is_respected(settings, connected, make_donor):
    settings.DEMO_MODE = True
    donor = make_donor("O+")
    donor.user.phone = "01012345678"
    donor.user.save()
    donor.notify_whatsapp = False
    donor.save()
    OutboundMessage.objects.create(donor=donor, channel="whatsapp", body="hi")
    MessageSender().run()
    assert not connected
