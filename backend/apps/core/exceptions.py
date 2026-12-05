"""Domain errors and the API's single error format.

Why it exists: services raise plain Python errors (they never build HTTP
responses), and this module turns every error, ours or DRF's, into one JSON
shape the frontend can rely on:

    {"error": {"code": "not_found", "message": "Donor not found.", "details": {}}}
"""
from __future__ import annotations

from typing import Any

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


class ServiceError(Exception):
    """Base class for business-rule errors raised by services.

    Attributes:
        code: short machine-readable slug, stable for the frontend to switch on.
        message: human-readable sentence (English; the frontend translates by `code`).
        status_code: HTTP status the API layer should use.
        details: optional extra data, e.g. field errors.
    """

    code: str = "error"
    status_code: int = status.HTTP_400_BAD_REQUEST
    default_message: str = "Something went wrong."

    def __init__(self, message: str | None = None, *, code: str | None = None, details: dict[str, Any] | None = None):
        self.message = message or self.default_message
        if code:
            self.code = code
        self.details = details or {}
        super().__init__(self.message)


class ValidationFailed(ServiceError):
    """Input is well-formed but breaks a business rule."""

    code = "validation_error"
    status_code = status.HTTP_400_BAD_REQUEST
    default_message = "Some fields are not valid."


class NotFound(ServiceError):
    """The requested object does not exist (or the caller may not know it exists)."""

    code = "not_found"
    status_code = status.HTTP_404_NOT_FOUND
    default_message = "Not found."


class Forbidden(ServiceError):
    """The caller is known but not allowed to do this."""

    code = "forbidden"
    status_code = status.HTTP_403_FORBIDDEN
    default_message = "You do not have permission to do this."


class Conflict(ServiceError):
    """The action clashes with the current state (duplicate, already done...)."""

    code = "conflict"
    status_code = status.HTTP_409_CONFLICT
    default_message = "This conflicts with the current state."


def error_body(code: str, message: str, details: dict[str, Any] | None = None) -> dict[str, Any]:
    """Build the standard error payload.

    Args:
        code: machine-readable slug.
        message: human-readable sentence.
        details: optional extra data (field errors, limits...).

    Returns:
        A dict ready to be sent as the JSON body.
    """
    return {"error": {"code": code, "message": message, "details": details or {}}}


def _is_wrapped_detail(detail: Any) -> bool:
    """True for errors shaped like `{"detail": ..., "code": ...}` (SimpleJWT does this)."""
    return isinstance(detail, dict) and "detail" in detail


def _drf_code(exc: drf_exceptions.APIException) -> str:
    """Pick a stable slug for a DRF exception (e.g. `not_authenticated`, `token_not_valid`)."""
    if isinstance(exc, drf_exceptions.ValidationError):
        return ValidationFailed.code
    if _is_wrapped_detail(exc.detail):
        return str(exc.detail.get("code", exc.default_code))  # type: ignore[union-attr]
    code = getattr(exc.detail, "code", None)
    return str(code or exc.default_code)


def _drf_message(exc: drf_exceptions.APIException) -> str:
    """Return a one-line message; field-level messages go into `details`."""
    if _is_wrapped_detail(exc.detail):
        return str(exc.detail["detail"])  # type: ignore[index]
    if isinstance(exc.detail, dict | list):
        return ValidationFailed.default_message
    return str(exc.detail)


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    """DRF `EXCEPTION_HANDLER`: convert any known error into the standard format.

    Unknown exceptions return None so Django logs them and answers 500, which is
    what we want: a bug should be loud, not disguised as a 400.
    """
    if isinstance(exc, ServiceError):
        return Response(error_body(exc.code, exc.message, exc.details), status=exc.status_code)

    # Let DRF turn Django's Http404/PermissionDenied into its own exceptions first.
    if isinstance(exc, Http404):
        exc = drf_exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = drf_exceptions.PermissionDenied()

    response = drf_exception_handler(exc, context)
    if response is None or not isinstance(exc, drf_exceptions.APIException):
        return response

    details: dict[str, Any] = {}
    if _is_wrapped_detail(exc.detail):
        pass  # already summarised in code + message; inner token internals are not useful to clients
    elif isinstance(exc.detail, dict):
        details = {"fields": exc.detail}
    elif isinstance(exc.detail, list):
        details = {"non_field_errors": exc.detail}
    if isinstance(exc, drf_exceptions.Throttled) and exc.wait is not None:
        details["retry_after_seconds"] = int(exc.wait)

    response.data = error_body(_drf_code(exc), _drf_message(exc), details)
    return response
