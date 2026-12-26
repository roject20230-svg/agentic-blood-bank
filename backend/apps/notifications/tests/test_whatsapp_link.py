"""WhatsApp by QR code (S-63): the bridge's rounds, the admin page, and who may get a message."""

from __future__ import annotations

from datetime import timedelta

import pytest
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.notifications.models import OutboundMessage, WhatsAppJob, WhatsAppLink
from apps.notifications.sending import MessageSender

pytestmark = pytest.mark.django_db
QR = "data:image/png;base64,QUJD"


@pytest.fixture
def sync(settings):
    settings.WHATSAPP_LINK_TOKEN = "s3cret"

    def _sync(state="ready", token="s3cret", **kwargs):  # noqa: S107 - test value
        body = {"state": state, "qr": "", "phone": "", "results": [], **kwargs}
        return APIClient().post(reverse("whatsapp-link-sync"), body, format="json", HTTP_X_LINK_TOKEN=token)

    return _sync


def _connect(sync, **kwargs):
    return sync("connected", phone="201012345678", **kwargs).json()


def _message(make_donor, email="", phone="01112345678"):
    donor = make_donor("O-")
    donor.user.phone, donor.user.email = phone, email
    donor.user.save()
    return OutboundMessage.objects.create(donor=donor, channel="whatsapp", body="O- is needed")


def test_the_bridge_needs_the_token(sync, settings):
    assert sync(token="wrong").status_code == 403
    settings.WHATSAPP_LINK_TOKEN = ""
    assert sync(token="").status_code == 403


def test_link_shows_the_qr_then_the_phone(auth_client, sync):
    client, _ = auth_client(role="admin")
    url = reverse("admin-whatsapp-link")
    assert client.get(url).json()["state"] == "offline"
    assert client.post(url, {"action": "link"}, format="json").status_code == 409  # the program is closed
    sync()
    assert client.post(url, {"action": "link"}, format="json").json()["state"] == "connecting"
    assert sync().json()["command"] == "link"
    assert sync("qr", qr=QR).json()["command"] == ""  # an order is given once
    shown = client.get(url)
    assert shown.json()["qr"] == QR and shown["Cache-Control"] == "no-store"
    _connect(sync)
    body = client.get(url).json()
    assert (body["state"], body["qr"], body["phone"]) == ("connected", "", "•••5678")


def test_only_admins_see_the_page_and_a_script_is_not_a_qr(auth_client, sync):
    client, _ = auth_client(role="staff")
    assert client.get(reverse("admin-whatsapp-link")).status_code == 403
    assert sync("qr", qr="javascript:alert(1)").status_code == 400


def test_a_silent_program_is_offline(auth_client, sync):
    _connect(sync)
    WhatsAppLink.objects.update(last_seen=timezone.now() - timedelta(minutes=5))
    client, _ = auth_client(role="admin")
    assert client.get(reverse("admin-whatsapp-link")).json()["state"] == "offline"


def test_a_donor_message_goes_out_once_and_its_result_is_shown(sync, make_donor, settings):
    settings.DEMO_MODE = False
    message = _message(make_donor)
    _connect(sync)
    MessageSender().run()
    jobs = _connect(sync)["messages"]
    assert [(j["to"], j["text"]) for j in jobs] == [("201112345678", "O- is needed")]
    assert _connect(sync)["messages"] == []  # never handed out twice
    _connect(sync, results=[{"id": jobs[0]["id"], "error": ""}])
    message.refresh_from_db()
    assert message.status == "sent"


def test_demo_mode_reaches_the_team_only(sync, make_donor, settings):
    settings.DEMO_MODE, settings.MESSAGE_TEST_EMAILS = True, ["team@gmail.com"]
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    _connect(sync)
    _message(make_donor, email="stranger@example.com")
    team = _message(make_donor, email="team@gmail.com", phone="01000000001")
    MessageSender().run()
    assert list(WhatsAppJob.objects.values_list("message_id", flat=True)) == [team.pk]


def test_nothing_is_queued_when_not_linked_or_switched_off(sync, make_donor, settings):
    settings.DEMO_MODE = False
    _message(make_donor)
    MessageSender().run()  # the program never called
    _connect(sync)
    message = _message(make_donor, phone="01000000002")
    message.donor.notify_whatsapp = False
    message.donor.notify_email = True
    message.donor.save()
    MessageSender().run()
    assert not WhatsAppJob.objects.exists()


def test_lost_and_old_jobs_fail_instead_of_being_sent_late(sync, make_donor, settings):
    settings.DEMO_MODE = False
    lost, old = _message(make_donor), _message(make_donor, phone="01000000003")
    past = timezone.now() - timedelta(hours=13)
    WhatsAppJob.objects.create(message=lost, to="1", text="x", status="taken", taken_at=past)
    WhatsAppJob.objects.filter(pk=WhatsAppJob.objects.create(message=old, to="2", text="x").pk).update(created_at=past)
    assert _connect(sync)["messages"] == []
    lost.refresh_from_db()
    old.refresh_from_db()
    assert (lost.error, old.error) == ("WhatsApp: no_report", "WhatsApp: expired")


def test_a_busy_program_gets_no_new_messages(sync, make_donor, settings):
    settings.DEMO_MODE = False
    _connect(sync)
    _message(make_donor)
    MessageSender().run()
    assert _connect(sync, busy=True)["messages"] == [] and len(_connect(sync)["messages"]) == 1


def test_the_admin_test_goes_to_the_linked_phone(auth_client, sync):
    _connect(sync)
    client, _ = auth_client(role="admin")
    client.post(reverse("admin-whatsapp-link"), {"action": "test"}, format="json")
    job = _connect(sync)["messages"][0]
    assert job["to"] == ""  # the bridge fills in its own number
    _connect(sync, results=[{"id": job["id"], "error": ""}])
    assert client.get(reverse("admin-whatsapp-link")).json()["last_test"] == {"status": "sent", "error": ""}
