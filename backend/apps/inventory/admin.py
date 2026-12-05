"""Admin for stock levels (until the inventory sprint computes them from units)."""
from django.contrib import admin

from .models import StockLevel


@admin.register(StockLevel)
class StockLevelAdmin(admin.ModelAdmin):
    list_display = ("blood_group", "units_available", "status", "updated_at")
