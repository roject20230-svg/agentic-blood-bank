"""Strict role access across the whole API (FR-02, FR-03): an audit that runs on every view.

The routes are read from Django's URL resolver, so a view added later is checked too:
- every view declares its permission classes from apps/accounts/permissions.py;
- a donor gets 403 on every staff-side endpoint (cases, requests, stock, units, lab,
  forecasts, AI agents, outreach, reports, users, audit log, messages);
- an anonymous visitor gets 401/403 on everything that is not public;
- public endpoints answer with aggregate, non-personal data only;
- donors and staff log in on separate pages; the wrong page is refused neutrally;
- every JWT carries the role.
"""

from __future__ import annotations

import re
from types import SimpleNamespace

import pytest
from django.urls import get_resolver, reverse
from rest_framework.permissions import AllowAny
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.accounts import permissions as perms
from apps.core.models import AuditLog
from conftest import TEST_PASSWORD

pytestmark = pytest.mark.django_db

METHODS = ("get", "post", "patch", "put", "delete")
#: Public on purpose: answers without a login (aggregate or the visitor's own input).
PUBLIC = (perms.IsPublic, AllowAny)
#: Open to any logged-in user, about themselves only (profile, own notifications, logout).
SELF = (perms.IsAuthenticatedUser,)
#: Machine-to-machine (GitHub Actions) with the X-Jobs-Token header.
JOBS = (perms.HasJobsToken, perms.HasWhatsAppLinkToken)
#: The donor area (own record only).
DONOR = (perms.IsDonor,)
#: API documentation (no data).
DOCS = {"SpectacularAPIView", "SpectacularSwaggerView"}


def _routes() -> list[tuple[str, type]]:
    def walk(patterns, prefix=""):
        for p in patterns:
            if hasattr(p, "url_patterns"):
                yield from walk(p.url_patterns, prefix + str(p.pattern))
            else:
                view = getattr(p.callback, "view_class", None) or getattr(p.callback, "cls", None)
                if view is not None and (prefix + str(p.pattern)).startswith("api/"):
                    yield prefix + str(p.pattern), view

    return list(walk(get_resolver().url_patterns))


def _url(route: str) -> str:
    """A concrete URL for a route pattern (placeholder ids: the permission check comes first)."""
    path = re.sub(r"<int:\w+>", "1", route)
    return "/" + re.sub(r"<(?:str:)?\w+>", "X-1", path)


def _permissions(view: type, method: str) -> list:
    """The permission instances a view applies to `method` (handles get_permissions overrides)."""
    instance = view()
    instance.request = SimpleNamespace(method=method.upper())
    instance.args, instance.kwargs, instance.format_kwarg = (), {}, None
    return instance.get_permissions()


def _endpoints(kind: str) -> list[tuple[str, str, str]]:
    """(route, method, view name) of one kind: "staff" (role-protected), "donor", "private" (not public)."""
    out = []
    for route, view in _routes():
        if view.__name__ in DOCS:
            continue
        for method in METHODS:
            if not hasattr(view, method):
                continue
            classes = tuple(type(p) for p in _permissions(view, method))
            is_public = any(issubclass(c, PUBLIC) for c in classes)
            is_jobs = any(issubclass(c, JOBS) for c in classes)
            is_self = classes and all(c in SELF for c in classes)
            is_donor = any(issubclass(c, DONOR) for c in classes)
            if kind == "staff" and not (is_public or is_jobs or is_self or is_donor):
                out.append((route, method, view.__name__))
            elif kind == "private" and not is_public:
                out.append((route, method, view.__name__))
    return out


STAFF_ENDPOINTS = _endpoints("staff")
PRIVATE_ENDPOINTS = _endpoints("private")


def test_the_audit_covers_every_staff_area():
    """Guard: the families the brief names are all in the protected set."""
    routes = " ".join(route for route, _, _ in STAFF_ENDPOINTS)
    for family in [
        "urgent-requests/review", "hospital-requests", "hospital/requests", "stock/summary", "units/",
        "lab/", "admin/forecasts", "agents/runs", "outreach", "admin/reports", "admin/users",
        "admin/audit-log", "admin/messages", "donors/", "dashboard/staff", "dashboard/admin",
    ]:  # fmt: skip
        assert family in routes, family


@pytest.mark.parametrize("route,view", [(r, v.__name__) for r, v in _routes()])
def test_every_view_declares_its_permissions(route, view):
    """No view relies on DRF's default: each sets permission_classes (or get_permissions)."""
    cls = dict(_routes())[route]
    if view in DOCS:
        return
    declared = any("permission_classes" in vars(k) or "get_permissions" in vars(k) for k in cls.__mro__[:-3])
    assert declared, f"{view} ({route}) does not declare permission_classes"
    for method in METHODS:
        if hasattr(cls, method):
            for permission in _permissions(cls, method):
                assert type(permission).__module__ == perms.__name__, f"{view}.{method}: {type(permission)}"


@pytest.fixture
def donor_client(api_client, make_donor):
    donor = make_donor()
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(donor.user).access_token}")
    return api_client


@pytest.mark.parametrize("route,method,view", STAFF_ENDPOINTS)
def test_a_donor_is_refused_on_every_staff_endpoint(donor_client, route, method, view):
    res = getattr(donor_client, method)(_url(route), {}, format="json")
    assert res.status_code == 403, f"{view} {method.upper()} {route} -> {res.status_code}"


@pytest.mark.parametrize("route,method,view", PRIVATE_ENDPOINTS)
def test_anonymous_is_refused_everywhere_but_public(api_client, route, method, view):
    res = getattr(api_client, method)(_url(route), {}, format="json")
    assert res.status_code in (401, 403), f"{view} {method.upper()} {route} -> {res.status_code}"


# --- Public data is aggregate and non-personal ------------------------------------------------------

PERSONAL_KEYS = {
    "phone", "contact_phone", "contact_name", "email", "national_id", "national_id_last4", "masked_national_id",
    "patient_ref", "ward", "first_name", "last_name", "full_name", "username", "donor_code", "birth_date",
    "reserved_for", "unit_number", "units_list", "address_home",
}  # fmt: skip


def _keys(data) -> set[str]:
    if isinstance(data, dict):
        return set(data) | {k for v in data.values() for k in _keys(v)}
    if isinstance(data, list):
        return {k for v in data for k in _keys(v)}
    return set()


def test_public_endpoints_answer_with_aggregate_non_personal_data(api_client, settings):
    from django.core.management import call_command

    settings.DEBUG = True
    call_command("seed", donors=5, verbosity=0)
    from apps.blood_requests.models import UrgentRequest

    code = UrgentRequest.objects.first().code
    for name, kwargs, query in [
        ("places", {}, {}),
        ("stock-needs", {}, {}),
        ("public-stats", {}, {}),
        ("compatibility", {}, {}),
        ("hospitals", {}, {}),
        ("urgent-request-status", {"code": code}, {}),
    ]:
        res = api_client.get(reverse(name, kwargs=kwargs), query)
        assert res.status_code == 200, name
        # Places carry each centre's PUBLISHED institutional phone number (S-06), never a person's.
        allowed = {"phone"} if name == "places" else set()
        leaked = (_keys(res.json()) & PERSONAL_KEYS) - allowed
        assert not leaked, f"{name} returns {leaked}"
    places = api_client.get(reverse("places")).json()
    assert all(p["phone"] == "" for p in places if p["type"] == "mobile_van")


def test_public_urgent_status_shows_progress_only(api_client, make_hospital):
    """Tracking codes are short: the public answer must not describe the case."""
    from apps.blood_requests.models import UrgentRequest

    request = UrgentRequest.objects.create(
        code="UR-2026-12345", hospital=make_hospital("kasr-alainy"), ward="ICU", blood_group="O-", component="rbc",
        units=2, urgency="critical", needed_by="2026-12-31T10:00:00Z", patient_ref="KA-1", contact_name="Dr. A",
        contact_phone="01000000000", doctor_confirmed=True,
    )  # fmt: skip
    body = api_client.get(reverse("urgent-request-status", kwargs={"code": request.code})).json()
    expected = {"code", "urgency", "units_requested", "units_ready", "stage", "rejected", "history", "updated_at"}
    assert set(body) == expected


# --- Three separate login tabs (FR-02) ---------------------------------------------------------------


def _login(client, username, portal):
    body = {"username": username, "password": TEST_PASSWORD, "portal": portal}
    return client.post(reverse("login"), body, format="json")


def test_a_donor_cannot_log_in_on_the_staff_portal(api_client, make_donor):
    donor = make_donor()
    res = _login(api_client, donor.user.username, "staff")
    assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"
    assert AuditLog.objects.filter(action="auth.login_wrong_portal").exists()
    assert _login(api_client, donor.user.username, "donor").status_code == 200


#: Each role's own login tab: donor -> donor, hospital requester -> hospital, everyone else -> staff.
OWN_PORTAL = {"donor": "donor", "staff": "staff", "admin": "staff", "lab": "staff", "requester": "hospital"}


@pytest.mark.parametrize("role", ["staff", "admin", "lab", "requester"])
def test_staff_accounts_cannot_log_in_on_the_donor_portal(api_client, make_user, role):
    user = make_user(role=role)
    res = _login(api_client, user.username, "donor")
    # The same neutral answer as a wrong password: the page does not reveal the account exists.
    assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"
    assert _login(api_client, user.username, OWN_PORTAL[role]).status_code == 200


@pytest.mark.parametrize("role,own", OWN_PORTAL.items())
def test_every_role_logs_in_only_on_its_own_tab(api_client, make_user, role, own):
    user = make_user(role=role)
    for portal in ("donor", "staff", "hospital"):
        res = _login(api_client, user.username, portal)
        if portal == own:
            assert res.status_code == 200
        else:
            assert res.status_code == 401 and res.json()["error"]["code"] == "invalid_credentials"


def test_the_portal_is_required(api_client, make_user):
    user = make_user(role="staff")
    res = api_client.post(reverse("login"), {"username": user.username, "password": TEST_PASSWORD}, format="json")
    assert res.status_code == 400 and "portal" in res.json()["error"]["details"]["fields"]


@pytest.mark.parametrize(
    "role,portal", [("donor", "donor"), ("staff", "staff"), ("lab", "staff"), ("requester", "hospital")]
)
def test_every_jwt_carries_the_role_also_after_refresh(api_client, make_user, role, portal):
    user = make_user(role=role)
    body = _login(api_client, user.username, portal).json()
    access = AccessToken(body["access"])
    assert access["role"] == role and access["portal"] == portal
    refreshed = api_client.post(reverse("token-refresh"), {"refresh": body["refresh"]}, format="json").json()
    assert AccessToken(refreshed["access"])["role"] == role


# --- Own data only ----------------------------------------------------------------------------------


def test_notifications_are_own_only(api_client, make_user):
    from apps.notifications.services import NotificationService

    me, other = make_user(role="staff"), make_user(role="staff")
    NotificationService.notify_users([other], kind="x", title=("Other's", "x"))
    api_client.credentials(HTTP_AUTHORIZATION=f"Bearer {RefreshToken.for_user(me).access_token}")
    assert api_client.get(reverse("notifications")).json()["count"] == 0
