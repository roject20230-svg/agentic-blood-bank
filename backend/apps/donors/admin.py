"""Donor admin. The national ID is never shown: only the masked last 4 digits."""
from django.contrib import admin

from .models import Donation, Donor


class DonationInline(admin.TabularInline):
    model = Donation
    extra = 0
    fields = ("donated_on", "place_label", "volume_ml")


@admin.register(Donor)
class DonorAdmin(admin.ModelAdmin):
    list_display = ("donor_code", "user", "blood_group", "governorate", "channel", "consent_messages")
    list_filter = ("blood_group", "governorate", "channel", "consent_messages")
    search_fields = ("donor_code", "user__first_name", "user__last_name", "national_id_last4")
    list_select_related = ("user",)
    exclude = ("national_id_encrypted", "national_id_hash")
    readonly_fields = ("donor_code", "masked_national_id", "birth_date", "consent_updated_at")
    inlines = [DonationInline]
