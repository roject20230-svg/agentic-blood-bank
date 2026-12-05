"""Tests for the standard error format produced by `api_exception_handler`."""
from __future__ import annotations

from django.http import Http404
from rest_framework import exceptions as drf_exceptions

from apps.core.exceptions import Conflict, NotFound, api_exception_handler, error_body


def _handle(exc: Exception):
    return api_exception_handler(exc, {})


def test_service_error_uses_its_code_status_and_details():
    res = _handle(Conflict("Already registered.", details={"field": "national_id"}))
    assert res is not None
    assert res.status_code == 409
    assert res.data == error_body("conflict", "Already registered.", {"field": "national_id"})


def test_service_error_code_can_be_overridden():
    res = _handle(NotFound(code="donor_not_found"))
    assert res is not None
    assert res.status_code == 404
    assert res.data["error"]["code"] == "donor_not_found"
    assert res.data["error"]["message"] == "Not found."


def test_drf_validation_error_keeps_field_errors_in_details():
    res = _handle(drf_exceptions.ValidationError({"email": ["Enter a valid email."]}))
    assert res is not None
    assert res.status_code == 400
    assert res.data["error"]["code"] == "validation_error"
    assert res.data["error"]["details"]["fields"]["email"] == ["Enter a valid email."]


def test_drf_auth_error_is_converted():
    res = _handle(drf_exceptions.NotAuthenticated())
    assert res is not None
    assert res.status_code == 401
    assert res.data["error"]["code"] == "not_authenticated"


def test_wrapped_detail_from_simplejwt_is_flattened():
    exc = drf_exceptions.AuthenticationFailed({"detail": "Token is invalid", "code": "token_not_valid"})
    res = _handle(exc)
    assert res is not None
    assert res.data == error_body("token_not_valid", "Token is invalid")


def test_django_404_is_converted():
    res = _handle(Http404())
    assert res is not None
    assert res.status_code == 404
    assert res.data["error"]["code"] == "not_found"


def test_throttled_reports_retry_after():
    res = _handle(drf_exceptions.Throttled(wait=42))
    assert res is not None
    assert res.status_code == 429
    assert res.data["error"]["details"]["retry_after_seconds"] == 42


def test_unknown_errors_are_left_for_django_to_report_as_500():
    assert _handle(RuntimeError("bug")) is None
