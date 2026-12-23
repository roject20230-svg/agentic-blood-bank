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
from apps.core.models import rested_since_last_donation
from apps.core.services import BaseService
from apps.donors.models import Donor

from .models import Notification, OutboundMessage, OutreachCampaign, OutreachRecipient
from .personal import places_for, reminder_body, shortage_body, stop_line
from .sending import is_team_contact

if TYPE_CHECKING:
    from apps.blood_requests.models import UrgentRequest

DAYS_BETWEEN_DONATIONS = 90
MAX_RECIPIENTS = 100
#: FR-47: a donor gets at most one outreach message (urgent or shortage) per week.
DAYS_BETWEEN_ALERTS = 7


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


def recently_messaged_donor_ids(*, since_days: int = DAYS_BETWEEN_ALERTS) -> set[int]:
    """Donors who already received (or have queued) an outreach message in the last week (FR-47)."""
    since = timezone.now() - timedelta(days=since_days)
    return set(
        OutboundMessage.objects.filter(created_at__gte=since, campaign__isnull=False)
        .exclude(status=OutboundMessage.Status.FAILED)
        .values_list("donor_id", flat=True)
    )


def eligible_donors_for(
    blood_group: str,
    *,
    today: date,
    near: tuple[float, float] | None = None,
    radius_km: float | None = None,
    governorate: str = "",
    ignore_recent: bool = False,
) -> list[Donor]:
    """Donors who may be contacted for a shortage of `blood_group`:
    compatible group, verified (S-53), consent given (FR-11), a channel switched on and alerts not paused (S-12),
    active account, not donated in the last 90 days, and no outreach message in the last 7 days (FR-47).

    For an urgent request `near` is the hospital and only donors within `radius_km` are kept
    (a donor without a shared location counts as the centre of their governorate; a donor we
    cannot place at all is kept only when in the hospital's governorate).
    Exact group first, then the nearest, then the longest since last donation.

    `ignore_recent` (live demo only, S-62): skip the 7-day rule, and put the team's own test
    addresses first so they really receive the demo message."""
    from apps.core.geo import as_point, distance_km, governorate_centres

    groups = donor_groups_for_shortage(blood_group)
    donors = (
        Donor.objects.filter(
            blood_group__in=groups, consent_messages=True, user__is_active=True, verified_at__isnull=False
        )
        # S-12: at least one channel on, and alerts not paused today.
        .filter(Q(notify_whatsapp=True) | Q(notify_email=True))
        .filter(Q(paused_until__isnull=True) | Q(paused_until__lt=today))
        .exclude(pk__in=set() if ignore_recent else recently_messaged_donor_ids())
        .annotate(last=Max("donations__donated_on"))
        .filter(Q(last__isnull=True) | rested_since_last_donation("last", today=today))
        .select_related("user")
    )
    distances: dict[int, float] = {}
    if near is not None and radius_km:
        centres = governorate_centres()
        kept = []
        for d in donors:
            point = as_point(d.latitude, d.longitude) or centres.get(d.governorate)
            if point is None:
                if governorate and d.governorate == governorate:
                    distances[d.pk] = radius_km
                    kept.append(d)
                continue
            km = distance_km(near, point)
            if km <= radius_km:
                distances[d.pk] = km
                kept.append(d)
        donors = kept  # type: ignore[assignment]
    ranked = sorted(
        donors, key=lambda d: (groups.index(d.blood_group), distances.get(d.pk, 0.0), d.last or date.min)
    )
    if ignore_recent:
        ranked.sort(key=lambda d: not is_team_contact(d))  # stable: the order above is kept
    return ranked[:MAX_RECIPIENTS]


def _messages(blood_group: str, kind: str, urgent: UrgentRequest | None = None) -> tuple[str, str]:
    if kind == OutreachCampaign.Kind.URGENT_ALERT and urgent is not None:
        # FR-47: donors go to the HOSPITAL's blood bank, with the request code to show there.
        h = urgent.hospital
        where_en = h.name_en + (f" ({h.address_en})" if h.address_en else "")
        where_ar = h.name_ar + (f" ({h.address_ar})" if h.address_ar else "")
        return (
            f"Urgent: a patient at {h.name_en} needs {blood_group} blood today. If you are well and can donate, "
            f"please go to the blood bank of {where_en} and give the code {urgent.code}.",
            f"عاجل: مريض في {h.name_ar} يحتاج إلى دم فصيلة {blood_group} اليوم. إذا كنت بصحة جيدة وتستطيع "
            f"التبرع، يُرجى التوجّه إلى بنك الدم في {where_ar} وذكر الكود {urgent.code}.",
        )
    if kind == OutreachCampaign.Kind.URGENT_ALERT:
        return (
            f"Urgent: a patient needs {blood_group} blood today. If you are well and can donate, please visit "
            "the main blood bank centre or an official van.",
            f"عاجل: مريض يحتاج إلى دم فصيلة {blood_group} اليوم. إذا كنت بصحة جيدة وتستطيع التبرع، يُرجى زيارة "
            "المركز الرئيسي لبنك الدم أو إحدى العربات الرسمية.",
        )
    return (
        f"Our {blood_group} stock is low. If you can donate this week, please visit the main centre or an official "
        "van (see the website).",
        f"مخزون فصيلة {blood_group} منخفض. إذا كنت تستطيع التبرع هذا الأسبوع، يُرجى زيارة المركز الرئيسي أو إحدى "
        "العربات الرسمية (انظر الموقع).",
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
        ignore_recent: bool = False,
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
        message_en, message_ar = _messages(blood_group, kind, urgent_request)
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
        near = radius = None
        governorate = ""
        if urgent_request is not None:
            from apps.core.geo import as_point
            from apps.core.models import CentreSettings

            hospital = urgent_request.hospital
            governorate = hospital.governorate
            near = as_point(hospital.latitude, hospital.longitude)
            radius = CentreSettings.load().alert_radius_km if near else None
        donors = eligible_donors_for(
            blood_group,
            today=today,
            near=near,
            radius_km=radius,
            governorate=governorate,
            ignore_recent=ignore_recent,
        )
        if near is None and governorate:  # hospital not on the map yet: its governorate only
            donors = [d for d in donors if d.governorate == governorate]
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
    def approve(self, campaign: OutreachCampaign, *, ignore_recent: bool = False) -> int:
        """Human approval: queue one message per recipient in their language and channel. Returns the count."""
        campaign = OutreachCampaign.objects.select_for_update().get(pk=campaign.pk)
        self._ensure_draft(campaign)
        urgent = campaign.urgent_request
        if urgent is not None and (urgent.rejected or urgent.stage == "received"):  # UrgentRequest.Stage.RECEIVED
            # S-23 / FR-46: donors are only alerted for a request the hospital (or staff, by phone) confirmed.
            raise Conflict("The urgent request is not confirmed.", code="urgent_not_confirmed")
        # FR-47: anyone messaged since the draft was made (another approved campaign) is skipped now.
        recipients = (
            Donor.objects.filter(pk__in=campaign.recipients.values("donor_id"))
            .exclude(pk__in=set() if ignore_recent else recently_messaged_donor_ids())
            .select_related("user")
        )
        recipients = list(recipients)
        places = places_for(recipients)

        def body(d: Donor) -> str:
            lang = "ar" if d.user.preferred_language == "ar" else "en"
            if campaign.kind == OutreachCampaign.Kind.SHORTAGE:
                return shortage_body(d, campaign.blood_group, places[d.pk], lang)
            text = campaign.message_ar if lang == "ar" else campaign.message_en  # the hospital and its code
            return f"{text}\n{stop_line(lang)}"

        messages = [OutboundMessage(donor=d, campaign=campaign, channel=d.channel, body=body(d)) for d in recipients]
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


#: FR-11: at most this many reminders per daily run (spreads a big backlog over days).
MAX_REMINDERS_PER_RUN = 200


def remind_eligible_donors(*, today: date | None = None) -> int:
    """FR-11: "You can donate again" — one in-app notification + one message per eligible date.

    Only verified, consenting, active donors with alerts on and not paused; once per
    next-eligible date (Donor.reminded_for), and never during the weekly outreach limit.
    """
    from apps.core.models import CentreSettings, donation_interval_days

    today = today or timezone.localdate()
    row = CentreSettings.load()
    if not row.reminders_enabled:
        return 0
    busy = recently_messaged_donor_ids()
    donors = (
        Donor.objects.filter(consent_messages=True, user__is_active=True, verified_at__isnull=False)
        .filter(Q(notify_whatsapp=True) | Q(notify_email=True))
        .filter(Q(paused_until__isnull=True) | Q(paused_until__lt=today))
        .annotate(last=Max("donations__donated_on"))
        .filter(last__isnull=False)
        .filter(rested_since_last_donation("last", today=today))
        .select_related("user")
    )
    sent = 0
    for donor in donors:
        due = donor.last + timedelta(days=donation_interval_days(donor.sex, row))
        if donor.reminded_for == due or donor.pk in busy:
            continue
        lang = "ar" if donor.user.preferred_language == "ar" else "en"
        body = reminder_body(donor, places_for([donor])[donor.pk], lang)
        OutboundMessage.objects.create(donor=donor, channel=donor.channel, body=body)
        NotificationService.notify_users(
            [donor.user],
            kind="donation_reminder",
            title=("You can donate again", "يمكنك التبرع مرة أخرى"),
            body=("Thank you for being a donor. Find a place near you.", "شكرًا لأنك متبرع. اعثر على مكان قريب منك."),
            link="/where-to-donate",
        )
        donor.reminded_for = due
        donor.save(update_fields=["reminded_for", "updated_at"])
        sent += 1
        if sent >= MAX_REMINDERS_PER_RUN:
            break
    return sent
