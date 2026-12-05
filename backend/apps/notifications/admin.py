"""Admin for notifications and outreach (read-only views of what was proposed, approved and queued)."""
from django.contrib import admin

from .models import Notification, OutboundMessage, OutreachCampaign


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("user", "kind", "title_en", "read_at", "created_at")
    list_filter = ("kind",)


@admin.register(OutreachCampaign)
class OutreachCampaignAdmin(admin.ModelAdmin):
    list_display = ("kind", "blood_group", "status", "proposed_by", "decided_by", "created_at")
    list_filter = ("status", "kind", "blood_group")


@admin.register(OutboundMessage)
class OutboundMessageAdmin(admin.ModelAdmin):
    list_display = ("donor", "channel", "status", "created_at", "sent_at")
    list_filter = ("status", "channel")
