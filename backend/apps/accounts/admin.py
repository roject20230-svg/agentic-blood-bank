"""Django admin for user accounts: lets an admin create staff/lab/requester users and set roles."""
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .models import User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    """Default Django user admin plus our role, phone and language fields."""

    list_display = ("username", "email", "role", "is_active", "last_login")
    list_filter = ("role", "is_active", "preferred_language")
    search_fields = ("username", "first_name", "last_name", "email")
    fieldsets = (*BaseUserAdmin.fieldsets, ("Blood bank", {"fields": ("role", "phone", "preferred_language")}))
    add_fieldsets = (*BaseUserAdmin.add_fieldsets, ("Blood bank", {"fields": ("role",)}))
