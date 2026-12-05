"""Read-only admin view of the audit log (FR-05): admins can search it, nobody can edit it."""
from __future__ import annotations

from typing import Any

from django.contrib import admin
from django.http import HttpRequest

from .models import AuditLog


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    """List/search audit rows; add, change and delete are disabled on purpose."""

    list_display = ("created_at", "action", "actor", "target")
    list_filter = ("action",)
    search_fields = ("action", "target", "actor__username")
    list_select_related = ("actor",)
    date_hierarchy = "created_at"

    def has_add_permission(self, request: HttpRequest) -> bool:
        """Rows are written by services only."""
        return False

    def has_change_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        """The trail is append-only."""
        return False

    def has_delete_permission(self, request: HttpRequest, obj: Any = None) -> bool:
        """The trail is append-only."""
        return False
