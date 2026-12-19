"""HTTP endpoints for authentication and the current user's profile.

Why it exists: translates HTTP to service calls and back. No business rules
here; see services.py. Endpoints:

    POST /api/auth/login/    -> tokens + profile           (public, throttled)
    POST /api/auth/refresh/  -> new rotated tokens          (public, throttled)
    POST /api/auth/logout/   -> blacklist refresh token     (logged in)
    POST /api/auth/password-reset/          -> always 204       (public, throttled)
    POST /api/auth/password-reset/confirm/  -> new password     (public, throttled)
    GET/PATCH /api/me/       -> own profile                 (logged in)
"""

from __future__ import annotations

from drf_spectacular.utils import extend_schema
from rest_framework import status
from rest_framework.exceptions import NotAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from .models import User
from .permissions import IsAuthenticatedUser, IsPublic
from .serializers import (
    LoginResultSerializer,
    LoginSerializer,
    MeSerializer,
    MeUpdateSerializer,
    MfaCodeSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RefreshInputSerializer,
    TokenPairSerializer,
)
from .services import AuthService, PasswordResetService, ProfileService, mfa_required, portal_of


class _AuthThrottledView(APIView):
    """Shared settings for login/refresh: public, no session auth, strict rate limit (brute-force guard)."""

    permission_classes = [IsPublic]
    authentication_classes: list[type] = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class LoginView(_AuthThrottledView):
    """Log in with username + password (FR-01)."""

    @extend_schema(request=LoginSerializer, responses={200: LoginResultSerializer}, tags=["auth"])
    def post(self, request: Request) -> Response:
        """Validate input, ask AuthService for tokens, return tokens + profile."""
        payload = LoginSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        service = AuthService()
        user = service.check_password(**payload.validated_data)
        # The admin tab is a door for admins only; tokens and the code step use the account's own portal.
        portal = portal_of(user)
        if mfa_required(user):
            # FR-01b: password accepted, no tokens yet. The page now asks for the 6-digit code.
            challenge = service.start_mfa(user, portal)
            body = {"mfa": "setup" if challenge.setup else "required", "mfa_token": challenge.mfa_token}
            if challenge.setup:
                body |= {"secret": challenge.secret, "otpauth_url": challenge.otpauth_url}
            return Response(body)
        pair = service.issue(user, portal)
        return Response({"access": pair.access, "refresh": pair.refresh, "user": MeSerializer(pair.user).data})


class LoginMfaView(_AuthThrottledView):
    """Second login step for team accounts: the 6-digit code from the authenticator app (FR-01b)."""

    @extend_schema(request=MfaCodeSerializer, responses={200: LoginResultSerializer}, tags=["auth"])
    def post(self, request: Request) -> Response:
        payload = MfaCodeSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        pair = AuthService().finish_mfa(**payload.validated_data)
        return Response({"access": pair.access, "refresh": pair.refresh, "user": MeSerializer(pair.user).data})


class RefreshView(_AuthThrottledView):
    """Swap a refresh token for a new pair (the old refresh token is blacklisted)."""

    throttle_scope = "token_refresh"

    @extend_schema(request=RefreshInputSerializer, responses={200: TokenPairSerializer}, tags=["auth"])
    def post(self, request: Request) -> Response:
        """Return a new access + refresh token."""
        payload = RefreshInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        pair = AuthService().refresh(refresh_token=payload.validated_data["refresh"])
        return Response({"access": pair.access, "refresh": pair.refresh})


class PasswordResetRequestView(_AuthThrottledView):
    """S-05: email a reset link. Same answer whether or not the email exists."""

    @extend_schema(request=PasswordResetRequestSerializer, responses={204: None}, tags=["auth"])
    def post(self, request: Request) -> Response:
        payload = PasswordResetRequestSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        PasswordResetService().request_reset(email=payload.validated_data["email"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetConfirmView(_AuthThrottledView):
    """Set a new password from the emailed link."""

    @extend_schema(request=PasswordResetConfirmSerializer, responses={204: None}, tags=["auth"])
    def post(self, request: Request) -> Response:
        payload = PasswordResetConfirmSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        data = payload.validated_data
        PasswordResetService().confirm(uid=data["uid"], token=data["token"], new_password=data["password"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class LogoutView(APIView):
    """End the session by blacklisting its refresh token."""

    permission_classes = [IsAuthenticatedUser]

    @extend_schema(request=RefreshInputSerializer, responses={204: None}, tags=["auth"])
    def post(self, request: Request) -> Response:
        """Blacklist the given refresh token; always 204 if it was ours or already unusable."""
        payload = RefreshInputSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        AuthService(actor=_current_user(request)).logout(refresh_token=payload.validated_data["refresh"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """Read or edit the logged-in user's own profile (FR-03). The frontend routes by `role`."""

    permission_classes = [IsAuthenticatedUser]

    @extend_schema(responses={200: MeSerializer}, tags=["account"])
    def get(self, request: Request) -> Response:
        """Return the current user's profile."""
        return Response(MeSerializer(request.user).data)

    @extend_schema(request=MeUpdateSerializer, responses={200: MeSerializer}, tags=["account"])
    def patch(self, request: Request) -> Response:
        """Update editable profile fields and return the new profile."""
        user = _current_user(request)
        payload = MeUpdateSerializer(user, data=request.data, partial=True)
        payload.is_valid(raise_exception=True)
        updated = ProfileService(actor=user).update(user, dict(payload.validated_data))
        return Response(MeSerializer(updated).data)


def _current_user(request: Request) -> User:
    """Return `request.user` typed as our User (permissions already guarantee it is authenticated)."""
    user = request.user
    if not isinstance(user, User):  # defensive: also narrows the type for readers and type checkers
        raise NotAuthenticated()
    return user
