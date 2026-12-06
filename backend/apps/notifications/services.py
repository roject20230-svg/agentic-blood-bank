"""Notification and outreach use-cases."""

from __future__ import annotations

from collections.abc import Iterable
from datetime import date, timedelta
from typing import TYPE_CHECKING

from django.db import transaction
from django.db.models import Max, Q
from django.utils import timezone

from apps.accounts.models import User
from apps.core.compatibility import donor_groups_for_shortage
from apps.core.exceptions import Conflict, ValidationFailed
from apps.core.services import BaseService
from apps.donors.models import Donor

from .models import Notification, OutboundMessage, OutreachCampaign, OutreachRecipient

if TYPE_CHECKING:
    from apps.blood_requests.models import UrgentRequest

DAYS_BETWEEN_DONATIONS = 90
MAX_RECIPIENTS = 100


class AuditAction:
    OUTREACH_PROPOSED = "outreach.proposed"
    OUTREACH_APPROVED = "outreach.approved"
    OUTREACH_REJECTED = "outreach.rejected"


class NotificationService:
    """Create in-app notifications. Stateless."""

    @staticmethod
    def notify_users(
        users: Iterable[User], *, kind: str, title: tuple[str, str], body: tuple[str, str] = ("", ""), link: str = ""
    ) -> int:
        """One notification per user. `title`/`body` are (English, Arabic). Returns how many."""
        rows = [
            Notification(
                user=u, kind=kind, title_en=title[0], title_ar=title[1], body_en=body[0], body_ar=body[1], link=link
            )
            for u in users
        ]
        Notification.objects.bulk_create(rows)
        return len(rows)

    @classmethod
    def notify_roles(cls, roles: Iterable[str], **kwargs: object) -> int:
        """Notify every active user with one of `roles` (admins always included)."""
        users = User.objects.filter(is_active=True).filter(Q(role__in=list(roles)) | Q(role=User.Role.ADMIN))
        return cls.notify_users(users, **kwargs)  # type: ignore[arg-type]

    @staticmethod
    def mark_read(user: User, *, ids: list[int] | None = None) -> int:
        """Mark the user's notifications read (all, or only `ids`). Returns how many changed."""
        qs = Notification.objects.filter(user=user, read_at__isnull=True)
        if ids is not None:
            qs = qs.filter(pk__in=ids)
        return qs.update(read_at=timezone.now())


def eligible_donors_for(blood_group: str, *, today: date) -> list[Donor]:
    """Donors who may be contacted for a shortage of `blood_group`:
    compatible group, verified (S-53), consent given (FR-11), a channel switched on and alerts not paused (S-12),
    active account, not donated in the last 90 days.
    Exact group first, then the longest since last donation."""
    groups = donor_groups_for_shortage(blood_group)
    cutoff = today - timedelta(days=DAYS_BETWEEN_DONATIONS)
    donors = (
        Donor.objects.filter(
            blood_group__in=groups, consent_messages=True, user__is_active=True, verified_at__isnull=False
        )
        # S-12: at least one channel on, and alerts not paused today.
        .filter(Q(notify_whatsapp=True) | Q(notify_email=True))
        .filter(Q(paused_until__isnull=True) | Q(paused_until__lt=today))
        .annotate(last=Max("donations__donated_on"))
        .filter(Q(last__isnull=True) | Q(last__lte=cutoff))
        .select_related("user")
    )
    ranked = sorted(donors, key=lambda d: (groups.index(d.blood_group), d.last or date.min))
    return ranked[:MAX_RECIPIENTS]


def _messages(blood_group: str, kind: str) -> tuple[str, str]:
    if kind == OutreachCampaign.Kind.URGENT_ALERT:
        return (
            f"Urgent: a patient needs {blood_group} blood today. If you are well and can donate, please visit "
            "the main blood bank centre or an official van. Reply STOP to stop these messages.",
            f"عاجل: مريض يحتاج إلى دم فصيلة {blood_group} اليوم. إذا كنت بصحة جيدة وتستطيع التبرع، يُرجى زيارة "
            "المركز الرئيسي لبنك الدم أو إحدى العربات الرسمية. أرسل STOP لإيقاف هذه الرسائل.",
        )
    return (
        f"Our {blood_group} stock is low. If you can donate this week, please visit the main centre or an official "
        "van (see the website). Reply STOP to stop these messages.",
        f"مخزون فصيلة {blood_group} منخفض. إذا كنت تستطيع التبرع هذا الأسبوع، يُرجى زيارة المركز الرئيسي أو إحدى "
        "العربات الرسمية (انظر الموقع). أرسل STOP لإيقاف هذه الرسائل.",
    )


class OutreachService(BaseService):
    """Propose, approve and reject donor outreach. Proposals never send anything."""

    @transaction.atomic
    def propose(
        self,
        *,
        blood_group: str,
        kind: str = OutreachCampaign.Kind.SHORTAGE,
        reason: tuple[str, str],
        urgent_request: UrgentRequest | None = None,
        proposed_by: str = "rules",
        today: date | None = None,
    ) -> OutreachCampaign:
        """Create a draft with the eligible donors, and tell staff it waits for approval.

        Shortage drafts are not duplicated: an open draft for the same group is returned instead.
        """
        today = today or timezone.localdate()
        if kind == OutreachCampaign.Kind.SHORTAGE:
            open_draft = OutreachCampaign.objects.filter(
                kind=kind, blood_group=blood_group, status=OutreachCampaign.Status.DRAFT
            ).first()
            if open_draft:
                return open_draft
        message_en, message_ar = _messages(blood_group, kind)
        campaign = OutreachCampaign.objects.create(
            kind=kind,
            blood_group=blood_group,
            urgent_request=urgent_request,
            reason_en=reason[0],
            reason_ar=reason[1],
            message_en=message_en,
            message_ar=message_ar,
            proposed_by=proposed_by,
        )
        donors = eligible_donors_for(blood_group, today=today)
        OutreachRecipient.objects.bulk_create([OutreachRecipient(campaign=campaign, donor=d) for d in donors])
        self.audit(AuditAction.OUTREACH_PROPOSED, target=campaign, recipients=len(donors), blood_group=blood_group)
        NotificationService.notify_roles(
            [User.Role.STAFF],
            kind="outreach_pending",
            title=(f"Outreach for {blood_group} waits for approval", f"تواصل لفصيلة {blood_group} بانتظار الموافقة"),
            body=(f"{len(donors)} donors proposed.", f"عدد المتبرعين المقترحين: {len(donors)}."),
            link="/dashboard/staff/outreach",
        )
        return campaign

    @transaction.atomic
    def approve(self, campaign: OutreachCampaign) -> int:
        """Human approval: queue one message per recipient in their language and channel. Returns the count."""
        campaign = OutreachCampaign.objects.select_for_update().get(pk=campaign.pk)
        self._ensure_draft(campaign)
        urgent = campaign.urgent_request
        if urgent is not None and (urgent.rejected or urgent.stage == "received"):  # UrgentRequest.Stage.RECEIVED
            # S-23 / FR-46: donors are only alerted for a request the hospital (or staff, by phone) confirmed.
            raise Conflict("The urgent request is not confirmed.", code="urgent_not_confirmed")
        recipients = Donor.objects.filter(pk__in=campaign.recipients.values("donor_id")).select_related("user")
        messages = [
            OutboundMessage(
                donor=d,
                campaign=campaign,
                channel=d.channel,
                body=campaign.message_ar if d.user.preferred_language == "ar" else campaign.message_en,
            )
            for d in recipients
        ]
        OutboundMessage.objects.bulk_create(messages)
        campaign.status = OutreachCampaign.Status.APPROVED
        campaign.decided_by = self.actor
        campaign.decided_at = timezone.now()
        campaign.save(update_fields=["status", "decided_by", "decided_at", "updated_at"])
        self.audit(AuditAction.OUTREACH_APPROVED, target=campaign, messages=len(messages))
        return len(messages)

    @transaction.atomic
    def reject(self, campaign: OutreachCampaign, *, reason: str) -> OutreachCampaign:
        """Human rejection with a reason; nothing is sent."""
        if not reason.strip():
            raise ValidationFailed(details={"fields": {"reason": ["A reason is required."]}})
        campaign = OutreachCampaign.objects.select_for_update().get(pk=campaign.pk)
        self._ensure_draft(campaign)
        campaign.status = OutreachCampaign.Status.REJECTED
        campaign.reject_reason = reason.strip()[:300]
        campaign.decided_by = self.actor
        campaign.decided_at = timezone.now()
        campaign.save(update_fields=["status", "reject_reason", "decided_by", "decided_at", "updated_at"])
        self.audit(AuditAction.OUTREACH_REJECTED, target=campaign)
        return campaign

    @staticmethod
    def _ensure_draft(campaign: OutreachCampaign) -> None:
        if campaign.status != OutreachCampaign.Status.DRAFT:
            raise Conflict("This outreach was already decided.", code="outreach_decided")
