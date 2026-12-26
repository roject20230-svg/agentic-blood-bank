"""Notifications and donor outreach.

* Notification     - in-app message for a staff/hospital/donor user (bell, S-60).
* OutreachCampaign - a PROPOSED list of donors to contact (shortage or urgent alert).
                     The system (later the AI agent) proposes; a human approves (FR-34, CLAUDE.md).
* OutboundMessage  - one WhatsApp/email message queued after approval (sent in the
                     messaging phase); also the admin notification log (S-56).
"""

from __future__ import annotations

from django.conf import settings
from django.db import models

from apps.core.models import TimeStampedModel
from apps.core.reference import BloodGroup


class Notification(models.Model):
    """In-app notification for one user."""

    class Kind(models.TextChoices):
        URGENT_REQUEST = "urgent_request", "New urgent request"
        HOSPITAL_REQUEST = "hospital_request", "Hospital request"
        REQUEST_UPDATE = "request_update", "Request update"
        EXPIRING_UNITS = "expiring_units", "Units expiring soon"
        OUTREACH_PENDING = "outreach_pending", "Outreach waiting for approval"
        VAN_REPORT = "van_report", "Van report"
        DONATION = "donation", "Donation"
        SYSTEM = "system", "System"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    title_en = models.CharField(max_length=140)
    title_ar = models.CharField(max_length=140)
    body_en = models.CharField(max_length=300, blank=True)
    body_ar = models.CharField(max_length=300, blank=True)
    #: Frontend path without the language prefix, e.g. "/dashboard/staff/urgent".
    link = models.CharField(max_length=200, blank=True)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "read_at"])]

    def __str__(self) -> str:
        return f"{self.user_id}: {self.title_en}"


class OutreachCampaign(TimeStampedModel):
    """A proposed set of donors to contact: sent after staff approve, or by the agents (autonomy on, FR-60)."""

    class Kind(models.TextChoices):
        SHORTAGE = "shortage", "Low stock"
        URGENT_ALERT = "urgent_alert", "Urgent request alert"

    class Status(models.TextChoices):
        DRAFT = "draft", "Waiting for approval"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    kind = models.CharField(max_length=14, choices=Kind.choices)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT, db_index=True)
    blood_group = models.CharField(max_length=3, choices=BloodGroup.choices)
    urgent_request = models.ForeignKey(
        "blood_requests.UrgentRequest", null=True, blank=True, on_delete=models.SET_NULL, related_name="campaigns"
    )
    reason_en = models.CharField(max_length=200)
    reason_ar = models.CharField(max_length=200)
    message_en = models.TextField(max_length=600)
    message_ar = models.TextField(max_length=600)
    #: Who proposed it: "rules" today, "ai_agent" once the agent exists.
    proposed_by = models.CharField(max_length=20, default="rules")
    #: True when the AI agent approved and sent it itself (autonomy on, critical shortage).
    auto_sent = models.BooleanField(default=False)
    decided_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    reject_reason = models.CharField(max_length=300, blank=True)
    donors = models.ManyToManyField("donors.Donor", through="OutreachRecipient", related_name="campaigns")

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.kind} {self.blood_group} ({self.status})"


class OutreachRecipient(models.Model):
    """A donor included in a campaign."""

    campaign = models.ForeignKey(OutreachCampaign, on_delete=models.CASCADE, related_name="recipients")
    donor = models.ForeignKey("donors.Donor", on_delete=models.CASCADE, related_name="+")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["campaign", "donor"], name="one_recipient_per_campaign")]

    def __str__(self) -> str:
        return f"campaign {self.campaign_id} -> donor {self.donor_id}"


class OutboundMessage(TimeStampedModel):
    """A WhatsApp/email message to a donor (queued here; sent by the messaging job)."""

    class Status(models.TextChoices):
        QUEUED = "queued", "Queued"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"
        #: Demo mode or no provider configured: written to the log, never sent (S-56).
        LOGGED = "logged", "Logged, not sent"

    donor = models.ForeignKey("donors.Donor", on_delete=models.CASCADE, related_name="messages")
    campaign = models.ForeignKey(
        OutreachCampaign, null=True, blank=True, on_delete=models.SET_NULL, related_name="messages"
    )
    channel = models.CharField(max_length=10)
    body = models.TextField(max_length=600)
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.QUEUED, db_index=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    error = models.CharField(max_length=300, blank=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.channel} to {self.donor_id} ({self.status})"


class WhatsAppLink(models.Model):
    """The one WhatsApp number linked by QR code, as last reported by whatsapp-bridge/ (row pk=1)."""

    class State(models.TextChoices):
        READY = "ready", "Program open, not linked"
        CONNECTING = "connecting", "Connecting"
        QR = "qr", "Waiting for the scan"
        CONNECTED = "connected", "Linked"

    state = models.CharField(max_length=12, choices=State.choices, default=State.READY)
    #: PNG data URL of the current code; empty as soon as it is scanned or expires.
    qr = models.TextField(blank=True)
    phone = models.CharField(max_length=15, blank=True)
    last_seen = models.DateTimeField(null=True, blank=True)
    #: "link" or "logout": the admin's order, given to the program on its next round.
    command = models.CharField(max_length=10, blank=True)
    commanded_at = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return f"WhatsApp link ({self.state})"

    @classmethod
    def load(cls) -> WhatsAppLink:
        return cls.objects.get_or_create(pk=1)[0]


class WhatsAppJob(TimeStampedModel):
    """One text for the linked number to send. No `message` = the admin's test; empty `to` = the number itself."""

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting"
        TAKEN = "taken", "Being sent"
        SENT = "sent", "Sent"
        FAILED = "failed", "Failed"

    message = models.ForeignKey(
        OutboundMessage, null=True, blank=True, on_delete=models.CASCADE, related_name="whatsapp_jobs"
    )
    to = models.CharField(max_length=15, blank=True)
    text = models.TextField()
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING, db_index=True)
    taken_at = models.DateTimeField(null=True, blank=True)
    error = models.CharField(max_length=60, blank=True)

    def __str__(self) -> str:
        return f"WhatsApp job {self.pk} ({self.status})"
