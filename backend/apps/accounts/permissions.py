"""Role-based permissions (FR-02). Use them on every view: permission_classes = [IsStaff]."""
from rest_framework.permissions import BasePermission

from .models import User


class HasRole(BasePermission):
    roles: tuple[str, ...] = ()

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(user and user.is_authenticated and (user.is_superuser or user.role in self.roles))


class IsAdmin(HasRole):
    roles = (User.Role.ADMIN,)


class IsStaff(HasRole):
    roles = (User.Role.ADMIN, User.Role.STAFF)


class IsLab(HasRole):
    roles = (User.Role.ADMIN, User.Role.LAB)


class IsRequester(HasRole):
    roles = (User.Role.ADMIN, User.Role.REQUESTER)


class IsDonor(HasRole):
    roles = (User.Role.DONOR,)
