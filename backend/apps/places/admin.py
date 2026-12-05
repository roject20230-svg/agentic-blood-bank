"""Admin for places: staff manage the centre, the van registry and visit schedule, and review reports."""
from django.contrib import admin

from .models import Centre, MobileUnit, UnitVisit, VanReport


@admin.register(Centre)
class CentreAdmin(admin.ModelAdmin):
    list_display = ("name_en", "governorate", "opens", "closes", "is_active")


class UnitVisitInline(admin.TabularInline):
    model = UnitVisit
    extra = 0
    fields = ("date", "opens", "closes", "name_en", "name_ar", "governorate")


@admin.register(MobileUnit)
class MobileUnitAdmin(admin.ModelAdmin):
    list_display = ("code", "plate", "team_leader_en", "registration_valid_until", "is_active")
    list_filter = ("is_active",)
    search_fields = ("code", "plate")
    inlines = [UnitVisitInline]


@admin.register(UnitVisit)
class UnitVisitAdmin(admin.ModelAdmin):
    list_display = ("unit", "date", "opens", "closes", "name_en", "governorate")
    list_filter = ("governorate", "date")
    list_select_related = ("unit",)


@admin.register(VanReport)
class VanReportAdmin(admin.ModelAdmin):
    list_display = ("reference", "reported_code", "status", "created_at")
    list_filter = ("status",)
    search_fields = ("reference", "reported_code", "location")
    readonly_fields = ("reference", "reported_code", "location", "details", "phone", "reviewed_by", "reviewed_at")
