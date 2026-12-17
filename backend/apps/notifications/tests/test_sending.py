"""Message delivery job (S-56): demo mode logs, email sends, quiet hours defer."""

from __future__ import annotations

from datetime import datetime, time

import pytest
from django.core import mail
from django.utils import timezone

from apps.notifications.models import OutboundMessage
from apps.notifications.sending import MessageSender, in_quiet_hours

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    "now,start,end,quiet",
    [(time(23), time(22), time(7), True), (time(6), time(22), time(7), True), (time(8), time(22), time(7), False),
     (time(13), time(12), time(14), True), (time(9), None, None, False)],
)  # fmt: skip
def test_quiet_hours(now, start, end, quiet):
    assert in_quiet_hours(now, start, end) is quiet


def test_email_is_sent_when_a_provider_is_configured(make_donor, settings):
    settings.DEMO_MODE = False
    settings.EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"
    donor = make_donor()
    donor.user.email = "d@example.org"
    donor.user.save()
    message = OutboundMessage.objects.create(donor=donor, channel="email", body="Hello")
    whatsapp = OutboundMessage.objects.create(donor=donor, channel="whatsapp", body="Hello")
    no_email = make_donor()
    whatsapp_only = OutboundMessage.objects.create(donor=no_email, channel="whatsapp", body="Hello")
    counts = MessageSender().run()
    # FR-37: WhatsApp falls back to email when the donor has an address; else it is logged.
    assert counts["sent"] == 2 and counts["logged"] == 1
    for m in (message, whatsapp, whatsapp_only):
        m.refresh_from_db()
    assert message.status == "sent" and whatsapp.status == "sent" and len(mail.outbox) == 2
    assert whatsapp_only.status == "logged"


def test_quiet_hours_defer_the_message(make_donor, settings):
    settings.DEMO_MODE = True
    donor = make_donor()
    donor.quiet_start, donor.quiet_end = time(22), time(8)
    donor.save()
    message = OutboundMessage.objects.create(donor=donor, channel="whatsapp", body="Hi")
    night = timezone.make_aware(datetime(2026, 12, 6, 23, 30))
    assert MessageSender().run(now=night)["deferred"] == 1
    message.refresh_from_db()
    assert message.status == "queued"
