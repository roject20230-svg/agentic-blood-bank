"""Role-based permissions for every API view (FR-02).

Why it exists: CLAUDE.md requires each view to declare `permission_classes`
from this file, so access rules are visible in one place and easy to review.

Usage:
    class StockView(APIView):
        permission_classes = [IsStaff]
"""
from __future__ import annotations

import hmac
from typing import TYPE_CHECKING, ClassVar

from django.conf import settings
from rest_framework.permissions import BasePermission

from .models import User

if TYPE_CHECKING:
    from rest_framework.request import Request
    from rest_framework.views import APIView


class IsPublic(BasePermission):
    """Anyone may call the view, logged in or not (public website pages, health check).

    Exists so public endpoints say so explicitly instead of silently using AllowAny.
    """

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Always allow."""
        return True


class IsAuthenticatedUser(BasePermission):
    """Any logged-in, active user, whatever their role (e.g. /api/me/, logout)."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow only authenticated, active accounts."""
        user = request.user
        return bool(user and user.is_authenticated and user.is_active)


class HasRole(IsAuthenticatedUser):
    """Allow logged-in users whose `role` is in `roles`. Superusers always pass.

    Subclass it and set `roles`; do not use it directly.
    """

    roles: ClassVar[tuple[str, ...]] = ()

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow when the user is authenticated and has one of the allowed roles."""
        if not super().has_permission(request, view):
            return False
        user = request.user
        return bool(user.is_superuser or getattr(user, "role", None) in self.roles)


class IsAdmin(HasRole):
    """System administrators only."""

    roles = (User.Role.ADMIN,)


class IsStaff(HasRole):
    """Blood bank staff (admins included, they can do everything staff can)."""

    roles = (User.Role.ADMIN, User.Role.STAFF)


class IsLab(HasRole):
    """Lab technicians (and admins)."""

    roles = (User.Role.ADMIN, User.Role.LAB)


class IsRequester(HasRole):
    """Hospital requesters (and admins)."""

    roles = (User.Role.ADMIN, User.Role.REQUESTER)


class IsHospitalRequester(HasRole):
    """Hospital requesters linked to a hospital (S-20…S-23, FR-26).

    Admins are not added: these screens show one hospital's own data, and an
    admin account belongs to no hospital. Without a hospital link the user is refused.
    """

    roles = (User.Role.REQUESTER,)

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow requesters that have a hospital profile."""
        return super().has_permission(request, view) and hasattr(request.user, "hospital_profile")


class IsTeam(HasRole):
    """Everyone who works with the blood bank: admin, staff, lab and hospital teams (not donors)."""

    roles = (User.Role.ADMIN, User.Role.STAFF, User.Role.LAB, User.Role.REQUESTER)


class IsDonor(HasRole):
    """Donors with a donor profile (S-10…S-12). Their screens show their own personal data,
    so admins are not added, and every query is scoped to `request.user.donor_profile`."""

    roles = (User.Role.DONOR,)

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow donors that have a donor profile."""
        return super().has_permission(request, view) and hasattr(request.user, "donor_profile")


class HasJobsToken(BasePermission):
    """Machine-to-machine access with the shared `X-Jobs-Token` header.

    Used by GitHub Actions cron to trigger daily jobs. Compared in constant time
    so the token cannot be guessed byte by byte from response timing.
    """

    header = "X-Jobs-Token"

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow only when JOBS_TOKEN is configured and the header matches it."""
        expected: str = settings.JOBS_TOKEN
        provided = request.headers.get(self.header, "")
        return bool(expected) and hmac.compare_digest(provided.encode(), expected.encode())


class HasWhatsAppLinkToken(BasePermission):
    """The WhatsApp bridge program (whatsapp-bridge/), with the shared `X-Link-Token` header."""

    def has_permission(self, request: Request, view: APIView) -> bool:
        """Allow only when WHATSAPP_LINK_TOKEN is configured and the header matches it."""
        expected: str = settings.WHATSAPP_LINK_TOKEN
        provided = request.headers.get("X-Link-Token", "")
        return bool(expected) and hmac.compare_digest(provided.encode(), expected.encode())
