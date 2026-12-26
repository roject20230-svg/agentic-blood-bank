"""WhatsApp linked by QR code (Baileys), through the small program in whatsapp-bridge/.

Vercel cannot hold a WhatsApp connection, so the bridge runs elsewhere and only calls US
(POST /api/whatsapp-link/sync/): it reports its state and the QR code, and takes what to do.
The admin page (S-63) reads the same row.

A job is handed out ONCE. If the bridge dies before reporting, the job is marked failed, never
sent again: a donor must not get the same alert twice.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import OutboundMessage, WhatsAppJob, WhatsAppLink
from .whatsapp import international, masked

#: No news for this long = the program is closed.
ONLINE_FOR = timedelta(seconds=90)
#: A blood alert that waited longer than this is out of date.
JOB_EXPIRES = timedelta(hours=12)
NO_REPORT = timedelta(minutes=10)
JOBS_PER_SYNC = 5
FAST_POLL, SLOW_POLL = 3, 30
TEST_TEXT = "Blood Bank: WhatsApp is linked. · بنك الدم: تم ربط الواتساب."
State = WhatsAppLink.State
Status = WhatsAppJob.Status


def is_enabled() -> bool:
    return bool(settings.WHATSAPP_LINK_TOKEN)


def _is_online(link: WhatsAppLink) -> bool:
    return link.last_seen is not None and timezone.now() - link.last_seen < ONLINE_FOR


def is_connected() -> bool:
    if not is_enabled():
        return False
    link = WhatsAppLink.load()
    return _is_online(link) and link.state == State.CONNECTED


def status() -> dict[str, Any]:
    """What the admin page shows."""
    link = WhatsAppLink.load()
    online = is_enabled() and _is_online(link)
    state = "not_configured" if not is_enabled() else link.state if online else "offline"
    if state == State.READY and link.command == "link":
        state = "connecting"  # pressed; the program picks it up in a moment
    last = WhatsAppJob.objects.filter(message=None).order_by("-pk").first()
    return {
        "state": state,
        "qr": link.qr if state == State.QR else "",
        "phone": masked(link.phone) if state == State.CONNECTED and link.phone else "",
        "waiting": WhatsAppJob.objects.filter(status__in=[Status.PENDING, Status.TAKEN]).count(),
        "last_test": {"status": last.status, "error": last.error} if last else None,
        "demo_mode": bool(getattr(settings, "DEMO_MODE", False)),
    }


def command(name: str) -> None:
    link = WhatsAppLink.load()
    link.command, link.commanded_at = name, timezone.now()
    link.save(update_fields=["command", "commanded_at"])


def enqueue(message: OutboundMessage, phone: str) -> None:
    WhatsAppJob.objects.create(message=message, to=international(phone), text=message.body)


def enqueue_test() -> None:
    """To the linked phone itself (empty `to`)."""
    WhatsAppJob.objects.create(text=TEST_TEXT)
    WhatsAppLink.objects.filter(pk=1).update(commanded_at=timezone.now())


@transaction.atomic
def sync(*, state: str, qr: str, phone: str, busy: bool, results: list[dict[str, Any]]) -> dict[str, Any]:
    """One round with the bridge: store its news, answer with what to do."""
    now = timezone.now()
    WhatsAppLink.load()
    link = WhatsAppLink.objects.select_for_update().get(pk=1)
    for result in results:
        _finish(WhatsAppJob.objects.filter(pk=result["id"], status=Status.TAKEN), error=result["error"])
    _finish(WhatsAppJob.objects.filter(status=Status.TAKEN, taken_at__lt=now - NO_REPORT), error="no_report")
    _finish(
        WhatsAppJob.objects.filter(status=Status.PENDING, created_at__lt=now - JOB_EXPIRES), error="expired"
    )
    order, link.command = link.command, ""
    link.state, link.qr, link.phone, link.last_seen = state, qr if state == State.QR else "", phone, now
    link.save()

    jobs: list[WhatsAppJob] = []
    if state == State.CONNECTED and order != "logout" and not busy:
        jobs = list(WhatsAppJob.objects.filter(status=Status.PENDING).order_by("pk")[:JOBS_PER_SYNC])
        WhatsAppJob.objects.filter(pk__in=[j.pk for j in jobs]).update(status=Status.TAKEN, taken_at=now)
    active = state in (State.CONNECTING, State.QR) or bool(order or jobs or busy)
    recent = link.commanded_at is not None and now - link.commanded_at < timedelta(minutes=3)
    return {
        "command": order,
        "messages": [{"id": j.pk, "to": j.to, "text": j.text} for j in jobs],
        "poll_seconds": FAST_POLL if active or recent else SLOW_POLL,
    }


def _finish(jobs: Any, *, error: str) -> None:
    """Close jobs and show the result on the donor's message (S-56)."""
    for job in jobs.select_related("message"):
        job.status = Status.FAILED if error else Status.SENT
        job.error = error
        job.save(update_fields=["status", "error", "updated_at"])
        message = job.message
        if message is None or message.status == OutboundMessage.Status.SENT:  # the email already arrived
            continue
        message.status = OutboundMessage.Status.FAILED if error else OutboundMessage.Status.SENT
        message.error = f"WhatsApp: {error}" if error else ""
        message.sent_at = None if error else timezone.now()
        message.save(update_fields=["status", "error", "sent_at", "updated_at"])
