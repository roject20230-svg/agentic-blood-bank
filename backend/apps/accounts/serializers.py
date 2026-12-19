"""Request/response shapes for the accounts API.

Why it exists: serializers only validate input and shape output. They hold
no business rules; those are in services.py.
"""

from __future__ import annotations

from rest_framework import serializers

from .models import User


class MeSerializer(serializers.ModelSerializer):
    """The logged-in user's profile, as returned by GET /api/me/ and login.

    The frontend uses `role` to pick a dashboard and `preferred_language` to pick /en or /ar.
    """

    class Meta:
        model = User
        fields = ["id", "username", "first_name", "last_name", "email", "phone", "role", "preferred_language"]
        read_only_fields = fields


class MeUpdateSerializer(serializers.ModelSerializer):
    """Fields a user may change about themselves (PATCH /api/me/)."""

    class Meta:
        model = User
        fields = ["first_name", "last_name", "email", "phone", "preferred_language"]


class LoginSerializer(serializers.Serializer):
    """Input of POST /api/auth/login/."""

    username = serializers.CharField(max_length=150)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
    #: Which login tab (FR-02): /login (donors), /staff/login (blood bank staff, lab, admin)
    #: or /hospital/login (hospital requesters).
    portal = serializers.ChoiceField(choices=["donor", "staff", "hospital", "admin"])


class MfaCodeSerializer(serializers.Serializer):
    """Input of POST /api/auth/login/mfa/ (FR-01b)."""

    mfa_token = serializers.CharField(max_length=500)
    code = serializers.RegexField(r"^[0-9 ]{6,7}$")


class RefreshInputSerializer(serializers.Serializer):
    """Input of POST /api/auth/refresh/ and /api/auth/logout/."""

    refresh = serializers.CharField()


class TokenPairSerializer(serializers.Serializer):
    """Output of refresh: a new access token and (rotated) refresh token."""

    access = serializers.CharField()
    refresh = serializers.CharField()


class LoginResultSerializer(TokenPairSerializer):
    """Output of login: the token pair plus the user's profile, saving one /me/ round-trip."""

    user = MeSerializer()


class PasswordResetRequestSerializer(serializers.Serializer):
    """Input of POST /api/auth/password-reset/."""

    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    """Input of POST /api/auth/password-reset/confirm/."""

    uid = serializers.CharField(max_length=64)
    token = serializers.CharField(max_length=128)
    password = serializers.CharField(max_length=128, write_only=True, trim_whitespace=False)
