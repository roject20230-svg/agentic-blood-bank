"""Admin for hospitals and urgent requests (read the timeline; actions go through the API services)."""
from django.contrib import admin

from .models import Hospital, UrgentRequest, UrgentRequestEvent


@admin.register(Hospital)
class HospitalAdmin(admin.ModelAdmin):
    list_display = ("name_en", "slug", "is_active")
    prepopulated_fields = {"slug": ("name_en",)}


class EventInline(admin.TabularInline):
    model = UrgentRequestEvent
    extra = 0
    readonly_fields = ("stage", "actor", "note", "at")
    can_delete = False


@admin.register(UrgentRequest)
class UrgentRequestAdmin(admin.ModelAdmin):
    list_display = ("code", "hospital", "blood_group", "units", "urgency", "stage", "rejected", "created_at")
    list_filter = ("stage", "urgency", "blood_group", "rejected")
    search_fields = ("code", "patient_ref")
    list_select_related = ("hospital",)
    readonly_fields = ("code", "stage", "rejected", "units_ready")
    inlines = [EventInline]
