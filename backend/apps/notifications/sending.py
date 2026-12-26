"""Deliver approved outreach messages (daily job; S-56 shows the result).

Only approved messages are queued: by staff (OutreachService.approve) or by the agents
while autonomy is on (apps.ai_agents.live.auto_send, FR-60). Here:
- demo mode (DEMO_MODE=True): messages are LOGGED, nothing leaves the server, EXCEPT to the
  team's own addresses in MESSAGE_TEST_EMAILS (the stock on the demo site is synthetic, so a
  stranger who tried the site must never be told to go and donate);
- email: sent with Django's mail settings (Brevo or Gmail SMTP from env vars),
  or LOGGED when only the console fallback is configured;
- WhatsApp: free only to the team's own phones (whatsapp.py, WHATSAPP_TEST_NUMBERS). For every
  other donor it falls back to EMAIL when they have an address (FR-37), and is LOGGED otherwise;
- a donor's quiet hours (S-12) are respected: the message waits for a later run.
"""

from __future__ import annotations

import logging
from datetime import datetime, time

from django.conf import settings
from django.core.mail import send_mail
from django.utils import timezone

from apps.core.services import BaseService
from apps.donors.models import Donor

from . import whatsapp, whatsapp_link
from .models import OutboundMessage

logger = logging.getLogger(__name__)

SUBJECT_NEEDED = "دمك مطلوب الآن · Your blood is needed"
SUBJECT_REMINDER = "يمكنك التبرع مرة أخرى · You can donate again"


class AuditAction:
    MESSAGES_PROCESSED = "messages.processed"


def in_quiet_hours(now: time, start: time | None, end: time | None) -> bool:
    """True when `now` falls in [start, end); the window may cross midnight (22:00–07:00)."""
    if start is None or end is None:
        return False
    if start < end:
        return start <= now < end
    return now >= start or now < end


def is_team_contact(donor: Donor) -> bool:
    """One of the team's own addresses or phones, which really receive messages on the demo site."""
    return donor.user.email.lower() in settings.MESSAGE_TEST_EMAILS or whatsapp.is_team_phone(donor.user.phone)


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

    @classmethod
    def _deliver(cls, message: OutboundMessage) -> tuple[str, str]:
        user = message.donor.user
        # A team member who registered as a donor gets the real WhatsApp message too. Meta only
        # says "accepted" (not "delivered"), so the email below is still sent.
        whatsapped = (
            message.donor.notify_whatsapp
            and whatsapp.is_team_phone(user.phone)
            and not whatsapp.send_text(user.phone, message.body)
        )
        status, error = cls._email(message, user.email)
        if not whatsapped and cls._linked(message):  # the number linked by QR code (S-63)
            whatsapp_link.enqueue(message, user.phone)
            if status != OutboundMessage.Status.SENT:
                return OutboundMessage.Status.LOGGED, "Handed to WhatsApp, waiting for the result."
        if whatsapped and status != OutboundMessage.Status.SENT:
            return OutboundMessage.Status.SENT, ""
        return status, error

    @staticmethod
    def _linked(message: OutboundMessage) -> bool:
        """May this message leave through the linked number? On the demo site: to the team only."""
        donor = message.donor
        if not donor.notify_whatsapp or not donor.user.phone:
            return False
        if getattr(settings, "DEMO_MODE", False) and not is_team_contact(donor):
            return False
        return whatsapp_link.is_connected()

    @staticmethod
    def _email(message: OutboundMessage, address: str) -> tuple[str, str]:
        if getattr(settings, "DEMO_MODE", False) and address.lower() not in settings.MESSAGE_TEST_EMAILS:
            logger.info("DEMO: message %s (%s) logged, not sent", message.pk, message.channel)
            return OutboundMessage.Status.LOGGED, "Demo mode: logged, not sent."
        if message.channel != "email" and not address:
            return OutboundMessage.Status.LOGGED, "No WhatsApp provider configured: logged, not sent."
        if settings.EMAIL_BACKEND.endswith("console.EmailBackend"):
            return OutboundMessage.Status.LOGGED, "No email provider configured: logged, not sent."
        if not address:
            return OutboundMessage.Status.FAILED, "The donor has no email address."
        subject = SUBJECT_NEEDED if message.campaign_id else SUBJECT_REMINDER
        try:
            send_mail(subject, message.body, None, [address])
        except Exception as exc:  # noqa: BLE001 - one bad address must not stop the batch
            logger.warning("Email to donor %s failed: %s", message.donor_id, exc)
            return OutboundMessage.Status.FAILED, f"Email failed: {exc.__class__.__name__}"
        return OutboundMessage.Status.SENT, ""
