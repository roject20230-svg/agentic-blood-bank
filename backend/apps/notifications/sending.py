"""Deliver approved outreach messages (daily job; S-56 shows the result).

Only approved messages are queued: by staff (OutreachService.approve) or by the agents
while autonomy is on (apps.ai_agents.live.auto_send, FR-60). Here:
- demo mode (DEMO_MODE=True): every message is LOGGED, nothing leaves the server;
- email: sent with Django's mail settings (Brevo or Gmail SMTP from env vars),
  or LOGGED when only the console fallback is configured;
- WhatsApp: no free provider is configured, so a WhatsApp message falls back to EMAIL
  when the donor has an email address (FR-37), and is LOGGED otherwise;
- a donor's quiet hours (S-12) are respected: the message waits for a later run.
"""

from __future__ import annotations

import logging
from datetime import datetime, time

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from apps.core.services import BaseService

from .models import OutboundMessage

logger = logging.getLogger(__name__)


class AuditAction:
    MESSAGES_PROCESSED = "messages.processed"


def in_quiet_hours(now: time, start: time | None, end: time | None) -> bool:
    """True when `now` falls in [start, end); the window may cross midnight (22:00–07:00)."""
    if start is None or end is None:
        return False
    if start < end:
        return start <= now < end
    return now >= start or now < end


class MessageSender(BaseService):
    def run(self, *, now: datetime | None = None) -> dict[str, int]:
        now = timezone.localtime(now or timezone.now())
        counts = {"sent": 0, "logged": 0, "failed": 0, "deferred": 0}
        queued = OutboundMessage.objects.filter(status=OutboundMessage.Status.QUEUED).select_related("donor__user")
        for message in queued:
            donor = message.donor
            if in_quiet_hours(now.time(), donor.quiet_start, donor.quiet_end):
                counts["deferred"] += 1
                continue
            status, error = self._deliver(message)
            message.status = status
            message.error = error[:300]
            message.sent_at = now if status == OutboundMessage.Status.SENT else None
            message.save(update_fields=["status", "error", "sent_at", "updated_at"])
            counts[status] += 1
        if any(counts.values()):
            self.audit(AuditAction.MESSAGES_PROCESSED, target="outbound_messages", **counts)
        return counts

    @staticmethod
    def _deliver(message: OutboundMessage) -> tuple[str, str]:
        if getattr(settings, "DEMO_MODE", False):
            logger.info("DEMO: message %s (%s) logged, not sent", message.pk, message.channel)
            return OutboundMessage.Status.LOGGED, "Demo mode: logged, not sent."
        address = message.donor.user.email
        if message.channel != "email" and not address:
            return OutboundMessage.Status.LOGGED, "No WhatsApp provider configured: logged, not sent."
        if settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
            return OutboundMessage.Status.LOGGED, "No email provider configured: logged, not sent."
        if not address:
            return OutboundMessage.Status.FAILED, "The donor has no email address."
        # FR-37: WhatsApp has no free provider here, so it falls back to email.
        try:
            send_mail("Blood bank · بنك الدم", message.body, None, [address])
        except Exception as exc:  # noqa: BLE001 - one bad address must not stop the batch
            logger.warning("Email to donor %s failed: %s", message.donor_id, exc)
            return OutboundMessage.Status.FAILED, f"Email failed: {exc.__class__.__name__}"
        return OutboundMessage.Status.SENT, ""
