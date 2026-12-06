"""Read queries for notifications and outreach."""

from __future__ import annotations

from django.db.models import Count, QuerySet

from apps.accounts.models import User

from .models import Notification, OutboundMessage, OutreachCampaign


def notification_list(*, user: User, unread_only: bool = False) -> QuerySet[Notification]:
    qs = Notification.objects.filter(user=user)
    return qs.filter(read_at__isnull=True) if unread_only else qs


def unread_count(*, user: User) -> int:
    return Notification.objects.filter(user=user, read_at__isnull=True).count()


def campaign_list(*, status: str | None = None) -> QuerySet[OutreachCampaign]:
    qs = OutreachCampaign.objects.select_related("decided_by", "urgent_request").annotate(
        recipient_count=Count("recipients")
    )
    return qs.filter(status=status) if status else qs


def outbound_message_list(*, status: str | None = None) -> QuerySet[OutboundMessage]:
    qs = OutboundMessage.objects.select_related("donor", "campaign")
    return qs.filter(status=status) if status else qs
