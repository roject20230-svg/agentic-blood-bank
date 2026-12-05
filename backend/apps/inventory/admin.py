"""Admin for blood units (read-mostly: actions go through the API services so they are audited)."""
from django.contrib import admin

from .models import BloodUnit


@admin.register(BloodUnit)
class BloodUnitAdmin(admin.ModelAdmin):
    list_display = ("unit_number", "blood_group", "component", "status", "expires_on", "reserved_for")
    list_filter = ("status", "blood_group", "component")
    search_fields = ("unit_number",)
    list_select_related = ("reserved_for",)
    readonly_fields = ("unit_number", "donation", "status", "reserved_for", "issued_at")
