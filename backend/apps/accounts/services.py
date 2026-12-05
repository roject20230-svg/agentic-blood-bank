"""Account use-cases: log in, refresh, log out, update own profile (FR-01, FR-03).

Why it exists: views stay thin and only translate HTTP <-> Python; the rules
(who may log in, token rotation and blacklisting, what a user may change about
themselves, what gets audited) live here and are unit-tested directly.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from django.contrib.auth import authenticate
from django.contrib.auth.models import update_last_login
from django.db import transaction
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core.exceptions import Forbidden, ServiceError
from apps.core.services import BaseService

from .models import User


class AuditAction:
    """Audit action names written by this app (kept together so reports can filter on them)."""

    LOGIN = "auth.login"
    LOGIN_FAILED = "auth.login_failed"
    LOGOUT = "auth.logout"
    PROFILE_UPDATED = "account.profile_updated"


class InvalidCredentials(ServiceError):
    """Wrong username/password, or the account is disabled. One message for both on purpose:
    telling them apart would let an attacker discover which accounts exist."""

    code = "invalid_credentials"
    status_code = status.HTTP_401_UNAUTHORIZED
    default_message = "Username or password is incorrect."


class InvalidToken(ServiceError):
    """A refresh token that is expired, malformed or already used/blacklisted."""

    code = "token_not_valid"
    status_code = status.HTTP_401_UNAUTHORIZED
    default_message = "Your session has expired. Please log in again."


@dataclass(frozen=True)
class TokenPair:
    """The result of a successful login or refresh.

    Attributes:
        access: short-lived JWT sent as `Authorization: Bearer ...`.
        refresh: longer-lived JWT used only to get a new pair.
        user: the account the tokens belong to (None on refresh, the client already has it).
    """

    access: str
    refresh: str
    user: User | None = None


class AuthService(BaseService):
    """Issues, rotates and revokes JWTs. Wraps SimpleJWT so views never touch it directly."""

    def login(self, *, username: str, password: str) -> TokenPair:
        """Check credentials and return a new token pair.

        Args:
            username: the account's username.
            password: the plain password (never logged or audited).

        Returns:
            TokenPair with the user attached.

        Raises:
            InvalidCredentials: wrong password, unknown user or inactive account.
        """
        user = authenticate(username=username, password=password)
        if not isinstance(user, User) or not user.is_active:
            # Username only, so failed attempts can be spotted; never the password.
            self.audit(AuditAction.LOGIN_FAILED, target=username[:60])
            raise InvalidCredentials()

        refresh = RefreshToken.for_user(user)
        update_last_login(sender=User, user=user)
        BaseService(actor=user).audit(AuditAction.LOGIN, target=user)
        return TokenPair(access=str(refresh.access_token), refresh=str(refresh), user=user)

    def refresh(self, *, refresh_token: str) -> TokenPair:
        """Exchange a refresh token for a new pair.

        With ROTATE_REFRESH_TOKENS + BLACKLIST_AFTER_ROTATION (see settings) the old
        refresh token is blacklisted, so a stolen one works at most once.

        Raises:
            InvalidToken: expired, malformed, blacklisted, or the user was disabled.
        """
        serializer = TokenRefreshSerializer(data={"refresh": refresh_token})
        try:
            serializer.is_valid(raise_exception=True)
        except (TokenError, drf_exceptions.AuthenticationFailed, drf_exceptions.ValidationError) as exc:
            raise InvalidToken() from exc
        data: dict[str, Any] = serializer.validated_data
        return TokenPair(access=data["access"], refresh=data.get("refresh", refresh_token))

    def logout(self, *, refresh_token: str) -> None:
        """Blacklist the caller's refresh token so it can never be used again.

        Idempotent: an already-blacklisted or expired token is simply ignored,
        because the end state (that token cannot be used) is already true.

        Raises:
            Forbidden: the token belongs to another user.
        """
        try:
            token = RefreshToken(refresh_token)  # type: ignore[arg-type]
        except TokenError:
            return
        owner_id = token.payload.get(jwt_settings.USER_ID_CLAIM)
        if self.actor is None or str(owner_id) != str(self.actor.pk):
            raise Forbidden("This session does not belong to you.")
        token.blacklist()
        self.audit(AuditAction.LOGOUT, target=self.actor)


class ProfileService(BaseService):
    """Lets a user edit their own non-sensitive profile fields (FR-03).

    `role`, `username` and `is_active` are deliberately not editable here: only an
    admin may change them, through the admin site or future admin endpoints.
    """

    EDITABLE_FIELDS: tuple[str, ...] = ("first_name", "last_name", "email", "phone", "preferred_language")

    @transaction.atomic
    def update(self, user: User, changes: dict[str, Any]) -> User:
        """Apply validated `changes` to `user` and audit which fields changed.

        Args:
            user: the account to change; must be the actor (users edit only themselves).
            changes: field -> new value, already validated by a serializer.

        Returns:
            The updated user.

        Raises:
            Forbidden: actor is not the user, or a non-editable field was passed.
        """
        if self.actor is None or self.actor.pk != user.pk:
            raise Forbidden("You can only edit your own profile.")
        illegal = set(changes) - set(self.EDITABLE_FIELDS)
        if illegal:
            raise Forbidden(f"These fields cannot be changed here: {', '.join(sorted(illegal))}.")

        changed = [field for field, value in changes.items() if getattr(user, field) != value]
        for field in changed:
            setattr(user, field, changes[field])
        if changed:
            user.save(update_fields=changed)
            # Field names only: the values may be personal data.
            self.audit(AuditAction.PROFILE_UPDATED, target=user, fields=changed)
        return user
