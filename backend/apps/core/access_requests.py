"""Team account requests, verified by phone before anyone gets access (FR-02b, S-04d, S-58).

Why it exists: blood bank data (stock, cases, hospital requests, donors) must only be seen by
people who really work in a blood bank, lab or hospital. So nobody can sign up for a team
account. The flow is:

1. Public form (S-04d): name, job title, role, workplace, work email/phone, licence number.
   The answer is always the same neutral "request received", so the form does not reveal
   which emails already have accounts.
2. Verification (S-58, admin): the admin calls the workplace's OFFICIAL number stored in the
   system (Hospital.phone, or the blood bank's own contact number) - never the number the
   person typed - and records who confirmed it (name + job title). For doctors, the admin
   also checks the licence number on the Egyptian Medical Syndicate site.
3. Decision (S-58, admin): approve -> the account is created and a one-time link to choose a
   password is emailed (the admin never sees or sets the password); reject -> with a reason.
   With ACCESS_REQUEST_FOUR_EYES=True, the admin who approves must be a different admin
   from the one who verified (two people must agree).

Every step is written to the audit log (FR-05).
"""

from __future__ import annotations

import secrets
from dataclasses import dataclass

from django.conf import settings
from django.db import transaction
from django.db.models import QuerySet
from django.utils import timezone

from apps.accounts.models import User
from apps.blood_requests.models import Hospital

from .exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from .models import AccessRequest, CentreSettings
from .services import AuditService, BaseService

#: Free personal mailboxes: not proof of anything, so the admin sees a warning.
PERSONAL_EMAIL_DOMAINS = frozenset(
    {"gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "icloud.com", "msn.com", "ymail.com"}
)
#: Official licence lookup for doctors (search by name or registration number).
LICENCE_LOOKUP_URL = "https://www.ems.org.eg"


class AuditAction:
    REQUESTED = "access_request.created"
    VERIFIED = "access_request.verified"
    APPROVED = "access_request.approved"
    REJECTED = "access_request.rejected"


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


def _new_code() -> str:
    """Short public reference, e.g. TR-2026-4F7Q2K (not guessable, not a sequence)."""
    alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
    while True:
        code = f"TR-{timezone.localdate().year}-" + "".join(secrets.choice(alphabet) for _ in range(6))
        if not AccessRequest.objects.filter(code=code).exists():
            return code


def official_phone(request: AccessRequest) -> str:
    """The number the admin must call: the hospital's, or this blood bank's own."""
    if request.role == AccessRequest.Role.REQUESTER:
        return request.hospital.phone if request.hospital else ""
    return CentreSettings.load().contact_phone


def is_personal_email(email: str) -> bool:
    return email.rsplit("@", 1)[-1].lower() in PERSONAL_EMAIL_DOMAINS


# --- Step 1: public form -------------------------------------------------------------------------


@dataclass(frozen=True)
class NewAccessRequest:
    full_name: str
    job_title: str
    role: str
    work_email: str
    work_phone: str
    hospital: str = ""
    department: str = ""
    licence_number: str = ""
    preferred_language: str = "ar"


def submit(data: NewAccessRequest) -> str:
    """Store a request and return its reference code.

    A duplicate (an account or an open request already uses this email) is NOT stored, but
    the caller gets a code all the same: the public answer never reveals who has an account.
    """
    hospital = None
    if data.role == AccessRequest.Role.REQUESTER:
        hospital = Hospital.objects.filter(slug=data.hospital, is_active=True).first() if data.hospital else None
        if hospital is None:
            raise _field_error("hospital", "Choose the hospital you work for.")
    email = data.work_email.strip().lower()
    open_statuses = (AccessRequest.Status.PENDING, AccessRequest.Status.VERIFIED)
    duplicate = (
        User.objects.filter(email__iexact=email).exists()
        or AccessRequest.objects.filter(work_email__iexact=email, status__in=open_statuses).exists()
    )
    code = _new_code()
    if duplicate:
        AuditService.record(action=AuditAction.REQUESTED, actor=None, target=code, details={"ignored": "duplicate"})
        return code
    request = AccessRequest.objects.create(
        code=code,
        full_name=data.full_name.strip(),
        job_title=data.job_title.strip(),
        role=data.role,
        hospital=hospital,
        department=data.department.strip(),
        work_email=email,
        work_phone=data.work_phone.strip(),
        licence_number=data.licence_number.strip(),
        preferred_language=data.preferred_language,
    )
    AuditService.record(action=AuditAction.REQUESTED, actor=None, target=request, details={"role": request.role})
    return code


# --- Admin: list and read --------------------------------------------------------------------------


def request_list(status: str | None = None) -> QuerySet[AccessRequest]:
    qs = AccessRequest.objects.select_related("hospital", "verified_by", "decided_by")
    return qs.filter(status=status) if status else qs


def request_by_code(code: str) -> AccessRequest:
    request = request_list().filter(code=code).first()
    if request is None:
        raise NotFound("No access request with this reference.")
    return request


def open_count() -> int:
    return AccessRequest.objects.filter(
        status__in=(AccessRequest.Status.PENDING, AccessRequest.Status.VERIFIED)
    ).count()


# --- Steps 2 and 3: verify, approve, reject ---------------------------------------------------------


@dataclass(frozen=True)
class Verification:
    confirmed: bool
    confirmed_by_name: str = ""
    confirmed_by_title: str = ""
    licence_checked: bool = False
    notes: str = ""


class AccessRequestService(BaseService):
    """Admin actions on a request. The actor must be an admin (the views enforce IsAdmin)."""

    @transaction.atomic
    def verify(self, request: AccessRequest, data: Verification) -> AccessRequest:
        """Record the phone call to the workplace's official number.

        confirmed=False (the workplace does not know this person) rejects the request at once.
        """
        request = AccessRequest.objects.select_for_update().get(pk=request.pk)
        if request.status != AccessRequest.Status.PENDING:
            raise Conflict("Only a request waiting for verification can be verified.")
        number = official_phone(request)
        if not number:
            raise Conflict(
                "The workplace has no official phone number in the system. Add it before verifying.",
                code="no_official_phone",
            )
        request.official_phone_called = number
        request.verification_notes = data.notes.strip()
        request.verified_by = self.actor
        request.verified_at = timezone.now()
        if not data.confirmed:
            request.status = AccessRequest.Status.REJECTED
            request.rejection_reason = "The workplace did not confirm this person on its official number."
            request.decided_by, request.decided_at = self.actor, request.verified_at
            request.save()
            self.audit(AuditAction.REJECTED, target=request, reason="not_confirmed_by_workplace")
            return request
        if not data.confirmed_by_name.strip() or not data.confirmed_by_title.strip():
            raise ValidationFailed(
                details={
                    "fields": {
                        name: ["Write who confirmed it at the workplace."]
                        for name, value in (
                            ("confirmed_by_name", data.confirmed_by_name),
                            ("confirmed_by_title", data.confirmed_by_title),
                        )
                        if not value.strip()
                    }
                }
            )
        if request.licence_number and not data.licence_checked:
            raise _field_error("licence_checked", "Check the licence number on the official site first.")
        request.confirmed_by_name = data.confirmed_by_name.strip()
        request.confirmed_by_title = data.confirmed_by_title.strip()
        request.licence_checked = data.licence_checked
        request.status = AccessRequest.Status.VERIFIED
        request.save()
        self.audit(AuditAction.VERIFIED, target=request, official_phone=number)
        return request

    @transaction.atomic
    def approve(self, request: AccessRequest, *, username: str) -> AccessRequest:
        """Create the account and email the one-time link to choose a password."""
        from .admin_portal import NewUser, UserAdminService

        request = AccessRequest.objects.select_for_update().get(pk=request.pk)
        if request.status != AccessRequest.Status.VERIFIED:
            raise Conflict("Verify the request by phone before approving it.", code="not_verified")
        if getattr(settings, "ACCESS_REQUEST_FOUR_EYES", False) and request.verified_by_id == self.actor.pk:
            raise Forbidden("Another admin must approve a request you verified.", code="four_eyes")
        first, _, last = request.full_name.partition(" ")
        user = UserAdminService(actor=self.actor).create(
            NewUser(
                username=username,
                first_name=first[:60],
                last_name=last[:60],
                email=request.work_email,
                role=request.role,
                preferred_language=request.preferred_language,
                hospital=request.hospital.slug if request.hospital else "",
            )
        )
        request.status = AccessRequest.Status.APPROVED
        request.account = user
        request.decided_by, request.decided_at = self.actor, timezone.now()
        request.save()
        self.audit(AuditAction.APPROVED, target=request, username=user.username, role=user.role)
        return request

    @transaction.atomic
    def reject(self, request: AccessRequest, *, reason: str) -> AccessRequest:
        request = AccessRequest.objects.select_for_update().get(pk=request.pk)
        if request.status not in (AccessRequest.Status.PENDING, AccessRequest.Status.VERIFIED):
            raise Conflict("This request is already closed.")
        if not reason.strip():
            raise _field_error("reason", "Write why the request is rejected.")
        request.status = AccessRequest.Status.REJECTED
        request.rejection_reason = reason.strip()
        request.decided_by, request.decided_at = self.actor, timezone.now()
        request.save()
        self.audit(AuditAction.REJECTED, target=request)
        return request
