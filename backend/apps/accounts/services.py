"""Account use-cases: log in, refresh, log out, update own profile (FR-01, FR-03).

Why it exists: views stay thin and only translate HTTP <-> Python; the rules
(who may log in, token rotation and blacklisting, what a user may change about
themselves, what gets audited) live here and are unit-tested directly.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.models import update_last_login
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.utils import timezone
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.settings import api_settings as jwt_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken

from apps.core import crypto
from apps.core.exceptions import Forbidden, ServiceError, ValidationFailed
from apps.core.services import BaseService

from . import totp
from .models import User

logger = logging.getLogger(__name__)


class AuditAction:
    """Audit action names written by this app (kept together so reports can filter on them)."""

    LOGIN = "auth.login"
    LOGIN_FAILED = "auth.login_failed"
    LOGIN_LOCKED = "auth.login_while_locked"
    ACCOUNT_LOCKED = "auth.account_locked"
    #: Right password, wrong login page (a donor on the staff portal or the other way round).
    LOGIN_WRONG_PORTAL = "auth.login_wrong_portal"
    LOGOUT = "auth.logout"
    PROFILE_UPDATED = "account.profile_updated"
    PASSWORD_RESET_REQUESTED = "auth.password_reset_requested"  # noqa: S105 - audit action name, not a secret
    PASSWORD_RESET_DONE = "auth.password_reset_done"  # noqa: S105 - audit action name, not a secret
    MFA_CHALLENGE = "auth.mfa_challenge"
    MFA_FAILED = "auth.mfa_failed"
    MFA_ENABLED = "auth.mfa_enabled"


class AccountLocked(ServiceError):
    """Too many wrong passwords in a row: the account waits LOCK_MINUTES before trying again."""

    code = "account_locked"
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    default_message = "Too many wrong passwords. This account is locked for 15 minutes."


#: After this many wrong passwords in a row, the account is locked for LOCK_MINUTES.
MAX_FAILED_LOGINS = 5
LOCK_MINUTES = 15


class InvalidCredentials(ServiceError):
    """Wrong username/password, or the account is disabled. One message for both on purpose:
    telling them apart would let an attacker discover which accounts exist."""

    code = "invalid_credentials"
    status_code = status.HTTP_401_UNAUTHORIZED
    default_message = "Username or password is incorrect."


class InvalidMfaCode(ServiceError):
    """The 6-digit code is wrong, already used, or the login step expired (start again)."""

    code = "invalid_mfa_code"
    status_code = status.HTTP_401_UNAUTHORIZED
    default_message = "The code is not valid. Check the app and try again."


class MfaExpired(ServiceError):
    """The second step came too late: log in with the password again."""

    code = "mfa_expired"
    status_code = status.HTTP_401_UNAUTHORIZED
    default_message = "This login step expired. Log in again."


#: How long the second step may take after the password was accepted.
MFA_STEP_SECONDS = 300
_MFA_SALT = "accounts.mfa-login"


def mfa_required(user: User) -> bool:
    """Team accounts (staff, lab, admin, hospital) need the second step (FR-01b).

    Donors do not (they see only their own data), nor do the team's shared demo logins.
    TEAM_MFA_REQUIRED=False switches it off (local development).
    """
    return bool(
        getattr(settings, "TEAM_MFA_REQUIRED", True) and user.role != User.Role.DONOR and not user.is_demo_account
    )


@dataclass(frozen=True)
class MfaChallenge:
    """Password accepted; now the code. `setup` is True the first time (scan the QR first)."""

    mfa_token: str
    setup: bool
    secret: str = ""
    otpauth_url: str = ""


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


class Portal:
    """The three separate login tabs (FR-02):
    - donor: donors (their donations, alerts, certificates);
    - staff: the blood bank team (staff, lab technicians, admins);
    - hospital: hospital requesters (blood requests for their own hospital).
    Donors never share a login page with the people who see cases, requests, stock or AI."""

    DONOR = "donor"
    STAFF = "staff"
    HOSPITAL = "hospital"
    #: A separate tab for administrators only. Admins may still use the medical team tab.
    ADMIN = "admin"
    CHOICES = (DONOR, STAFF, HOSPITAL, ADMIN)


def portal_of(user: User) -> str:
    """The only portal this account may log in through."""
    if user.role == User.Role.DONOR:
        return Portal.DONOR
    if user.role == User.Role.REQUESTER:
        return Portal.HOSPITAL
    return Portal.STAFF


class AuthService(BaseService):
    """Issues, rotates and revokes JWTs. Wraps SimpleJWT so views never touch it directly."""

    def login(self, *, username: str, password: str, portal: str) -> TokenPair:
        """Check credentials and the login page, and return a new token pair.

        Args:
            username: the account's username.
            password: the plain password (never logged or audited).
            portal: "donor", "staff" or "hospital": the login tab used. An account on any tab
                other than its own (e.g. a donor on the staff tab) gets the SAME neutral error as a
                wrong password, so the page does not reveal which accounts exist.

        Returns:
            TokenPair with the user attached.

        Raises:
            InvalidCredentials: wrong password, unknown user or inactive account.
        """
        user = self.check_password(username=username, password=password, portal=portal)
        if mfa_required(user):
            # Never skip the code step: callers must use start_mfa / finish_mfa for these accounts.
            raise Forbidden("This account also needs a code from the authenticator app.", code="mfa_required")
        return self.issue(user, portal_of(user))

    def check_password(self, *, username: str, password: str, portal: str) -> User:
        """First step: right password on the right tab. Raises InvalidCredentials otherwise."""
        account = User.objects.filter(username__iexact=username).first()
        now = timezone.now()
        if account and account.locked_until and account.locked_until > now:
            self.audit(AuditAction.LOGIN_LOCKED, target=account)
            raise AccountLocked()
        user = authenticate(username=username, password=password)
        if not isinstance(user, User) or not user.is_active:
            # Username only, so failed attempts can be spotted; never the password.
            self.audit(AuditAction.LOGIN_FAILED, target=username[:60])
            # The team's shared demo logins are never locked (anyone could lock them during the demo).
            if account and account.is_active and not account.is_demo_account:
                account.failed_logins += 1
                fields = ["failed_logins"]
                if account.failed_logins >= MAX_FAILED_LOGINS:
                    account.locked_until = now + timedelta(minutes=LOCK_MINUTES)
                    account.failed_logins = 0
                    fields.append("locked_until")
                    self.audit(AuditAction.ACCOUNT_LOCKED, target=account, minutes=LOCK_MINUTES)
                account.save(update_fields=fields)
            raise InvalidCredentials()
        if user.failed_logins or user.locked_until:
            user.failed_logins, user.locked_until = 0, None
            user.save(update_fields=["failed_logins", "locked_until"])
        allowed = user.role == User.Role.ADMIN if portal == Portal.ADMIN else portal_of(user) == portal
        if not allowed:
            self.audit(AuditAction.LOGIN_WRONG_PORTAL, target=user, portal=portal)
            raise InvalidCredentials()
        return user

    def start_mfa(self, user: User, portal: str) -> MfaChallenge:
        """After the password: hand out a short-lived signed token for the code step.

        The first time, a new secret is created (stored encrypted) and returned once, with the
        QR link, so the person can add it to their authenticator app.
        """
        token = signing.dumps({"uid": user.pk, "portal": portal}, salt=_MFA_SALT)
        BaseService(actor=user).audit(AuditAction.MFA_CHALLENGE, target=user, setup=not user.mfa_enabled)
        if user.mfa_enabled:
            return MfaChallenge(mfa_token=token, setup=False)
        if not user.mfa_secret:
            user.mfa_secret = crypto.encrypt(totp.new_secret())
            user.save(update_fields=["mfa_secret"])
        secret = crypto.decrypt(user.mfa_secret)
        return MfaChallenge(
            mfa_token=token, setup=True, secret=secret, otpauth_url=totp.otpauth_url(secret, user.username)
        )

    @transaction.atomic
    def finish_mfa(self, *, mfa_token: str, code: str) -> TokenPair:
        """Second step: check the 6-digit code, then issue the tokens."""
        try:
            data = signing.loads(mfa_token, salt=_MFA_SALT, max_age=MFA_STEP_SECONDS)
        except signing.BadSignature as exc:  # includes SignatureExpired
            raise MfaExpired() from exc
        user = User.objects.select_for_update().filter(pk=data.get("uid"), is_active=True).first()
        if user is None or not user.mfa_secret or portal_of(user) != data.get("portal"):
            raise MfaExpired()
        step = totp.verify(crypto.decrypt(user.mfa_secret), code, last_step=user.mfa_last_step)
        if step is None:
            BaseService(actor=user).audit(AuditAction.MFA_FAILED, target=user)
            raise InvalidMfaCode()
        user.mfa_last_step = step
        fields = ["mfa_last_step"]
        if not user.mfa_enabled:
            user.mfa_enabled = True
            fields.append("mfa_enabled")
            BaseService(actor=user).audit(AuditAction.MFA_ENABLED, target=user)
        user.save(update_fields=fields)
        return self.issue(user, data["portal"])

    def issue(self, user: User, portal: str) -> TokenPair:
        """Create the JWT pair for a user who passed every step."""
        refresh = RefreshToken.for_user(user)
        # Every token carries the role and portal (copied into each access token and kept on
        # refresh). The API still checks the role in the database on every request.
        refresh["role"] = user.role
        refresh["portal"] = portal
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


class InvalidResetLink(ServiceError):
    """The reset link is malformed, expired (30 min) or already used."""

    code = "invalid_reset_link"
    status_code = status.HTTP_400_BAD_REQUEST
    default_message = "This reset link is invalid or has expired. Please request a new one."


_RESET_EMAIL = {
    "en": (
        "Reset your Blood Bank password",
        "Hello {name},\n\nUse this link to choose a new password (valid for 30 minutes):\n{link}\n\n"
        "If you did not ask for this, you can ignore this email.",
    ),
    "ar": (
        "إعادة تعيين كلمة مرور بنك الدم",
        "مرحبًا {name}،\n\nاستخدم هذا الرابط لاختيار كلمة مرور جديدة (صالح لمدة 30 دقيقة):\n{link}\n\n"
        "إذا لم تطلب ذلك، يمكنك تجاهل هذه الرسالة.",
    ),
}


class PasswordResetService(BaseService):
    """S-05: email a one-time link; set a new password from it."""

    def request_reset(self, *, email: str) -> None:
        """Email a reset link to active accounts with this email. Silent when none match,
        so the endpoint cannot be used to discover who has an account."""
        for user in User.objects.filter(email__iexact=email.strip(), is_active=True):
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            lang = user.preferred_language if user.preferred_language in _RESET_EMAIL else "ar"
            link = f"{settings.FRONTEND_URL}/{lang}/reset-password?uid={uid}&token={token}"
            subject, body = _RESET_EMAIL[lang]
            try:
                send_mail(subject, body.format(name=user.first_name or user.username, link=link), None, [user.email])
            except Exception:  # noqa: BLE001 - a mail outage must not turn into a 500
                # Answering 500 here (and 204 for unknown emails) would reveal which emails have accounts.
                logger.exception("Password reset email could not be sent (user id %s).", user.pk)
            BaseService(actor=None).audit(AuditAction.PASSWORD_RESET_REQUESTED, target=user)

    @transaction.atomic
    def confirm(self, *, uid: str, token: str, new_password: str) -> User:
        """Set the new password and log the user out everywhere (all refresh tokens blacklisted).

        Raises:
            InvalidResetLink: bad uid/token.
            ValidationFailed: the password fails the password policy.
        """
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(uid)), is_active=True)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError) as exc:
            raise InvalidResetLink() from exc
        if not default_token_generator.check_token(user, token):
            raise InvalidResetLink()
        try:
            validate_password(new_password, user=user)
        except DjangoValidationError as exc:
            raise ValidationFailed(details={"fields": {"password": list(exc.messages)}}) from exc
        user.set_password(new_password)  # also invalidates the token (it hashes the password)
        user.save(update_fields=["password"])
        for outstanding in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=outstanding)
        BaseService(actor=user).audit(AuditAction.PASSWORD_RESET_DONE, target=user)
        return user
