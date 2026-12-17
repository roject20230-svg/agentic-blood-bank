"""Admin dashboard (S-50…S-56): KPIs, reports, users & roles, settings, audit log, message log.

Reads and writes for the admin role only (views use IsAdmin). Every change is audited.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from django.db import transaction
from django.db.models import (
    Avg,
    Case,
    Count,
    DurationField,
    ExpressionWrapper,
    F,
    IntegerField,
    Q,
    QuerySet,
    Sum,
    Value,
    When,
)
from django.db.models.functions import TruncMonth
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.services import PasswordResetService
from apps.ai_agents.models import DailyDemand
from apps.blood_requests.models import Hospital, HospitalRequest, HospitalStaffProfile
from apps.core.exceptions import Conflict, NotFound, ValidationFailed
from apps.core.models import AuditLog, CentreSettings
from apps.core.reference import BloodGroup
from apps.core.services import BaseService
from apps.donors.models import Donation, Donor
from apps.inventory.models import BloodUnit, StockThreshold
from apps.inventory.selectors import expiring_units, stock_summary
from apps.inventory.thresholds import CRITICAL_BELOW, LOW_BELOW
from apps.notifications.models import OutboundMessage
from apps.places.models import VAN_CODE_PATTERN, Centre, MobileUnit


class AuditAction:
    USER_CREATED = "user.created"
    USER_UPDATED = "user.updated"
    DONOR_VERIFIED = "donor.verified"
    SETTINGS_UPDATED = "settings.updated"
    VAN_SAVED = "mobile_unit.saved"
    MFA_RESET = "user.mfa_reset"


#: Roles an admin can give from S-53. Donor accounts come only from sign-up / staff
#: registration (they need a donor profile), so "donor" is never assigned here.
ASSIGNABLE_ROLES = (User.Role.ADMIN, User.Role.STAFF, User.Role.LAB, User.Role.REQUESTER)
REPORT_MONTHS = 12


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


# --- S-50 KPIs ---------------------------------------------------------------------------------


def _month_start(day: date, months_back: int) -> date:
    year, month = day.year, day.month - months_back
    while month <= 0:
        month += 12
        year -= 1
    return date(year, month, 1)


def admin_kpis(today: date) -> dict[str, object]:
    """S-50: stock by group, expiring units, requests fulfilled, response time, active donors, 6-month trend."""
    window = timezone.now() - timedelta(days=30)
    recent = HospitalRequest.objects.filter(created_at__gte=window)
    closed = recent.exclude(status__in=HospitalRequest.OPEN).exclude(status=HospitalRequest.Status.CANCELLED)
    issued = closed.filter(status=HospitalRequest.Status.ISSUED, issued_at__isnull=False)
    duration = ExpressionWrapper(F("issued_at") - F("created_at"), output_field=DurationField())
    avg = issued.aggregate(avg=Avg(duration))["avg"]
    expiring = expiring_units(today=today)
    donors = Donor.objects.filter(user__is_active=True)
    return {
        "stock": stock_summary(),
        "expiring_count": expiring.count(),
        "expiring": [
            {
                "unit_number": u.unit_number,
                "blood_group": u.blood_group,
                "component": u.component,
                "expires_on": u.expires_on,
            }
            for u in expiring[:5]
        ],
        "requests_closed_30d": closed.count(),
        "requests_issued_30d": issued.count(),
        "fulfilment_rate": round(issued.count() / closed.count(), 3) if closed.exists() else None,
        "avg_response_hours": round(avg.total_seconds() / 3600, 1) if avg else None,
        "active_donors": donors.filter(donations__donated_on__gte=today - timedelta(days=365)).distinct().count(),
        "total_donors": donors.count(),
        "pending_donors": donors.filter(verified_at__isnull=True).count(),
        "trend": monthly_report(today, months=6),
    }


# --- S-52 reports ------------------------------------------------------------------------------


def monthly_report(today: date, months: int = REPORT_MONTHS) -> list[dict[str, object]]:
    """Per month (oldest first): donations, units used (issued), discarded and expired units.

    Discards/expiries are dated by the unit's last change, which is when its status changed.
    """
    start = _month_start(today, months - 1)
    rows: dict[date, dict[str, object]] = {}
    for i in range(months):
        month = _month_start(today, months - 1 - i)
        rows[month] = {"month": month.strftime("%Y-%m"), "donations": 0, "used": 0, "discarded": 0, "expired": 0}

    def add(qs: QuerySet, field: str, key: str, value: object = None) -> None:
        for row in qs.annotate(m=TruncMonth(field)).values("m").annotate(n=value or Count("pk")):
            month = row["m"].date() if isinstance(row["m"], datetime) else row["m"]
            if month in rows:
                rows[month][key] = row["n"] or 0

    add(Donation.objects.filter(donated_on__gte=start), "donated_on", "donations")
    add(DailyDemand.objects.filter(day__gte=start), "day", "used", Sum("units"))
    for status in ("discarded", "expired"):
        add(BloodUnit.objects.filter(status=status, updated_at__date__gte=start), "updated_at", status)
    return list(rows.values())


def monthly_report_csv(today: date) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer)
    writer.writerow(["month", "donations", "units_used", "units_discarded", "units_expired"])
    for row in monthly_report(today):
        writer.writerow([row["month"], row["donations"], row["used"], row["discarded"], row["expired"]])
    return buffer.getvalue()


def monthly_report_xlsx(today: date) -> bytes:
    """FR-24: the same report as an Excel workbook (English + Arabic headers, a total row)."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = "Monthly report"
    ws.append(["Agentic Based Blood Bank — monthly report / التقرير الشهري"])
    ws.append([f"Generated {today:%Y-%m-%d}"])
    ws.append([])
    headers = ["Month / الشهر", "Donations / التبرعات", "Units used / المستخدمة"]
    ws.append([*headers, "Discarded / المستبعدة", "Expired / المنتهية"])
    header_row = ws.max_row
    rows = monthly_report(today)
    for row in rows:
        ws.append([row["month"], row["donations"], row["used"], row["discarded"], row["expired"]])
    first, last = header_row + 1, ws.max_row
    ws.append(["Total / الإجمالي", *[f"=SUM({c}{first}:{c}{last})" for c in "BCDE"]])
    ws["A1"].font = Font(bold=True, size=14, color="A8323C")
    for cell in ws[header_row]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="C8404B")
        cell.alignment = Alignment(horizontal="center", wrap_text=True)
    for cell in ws[ws.max_row]:
        cell.font = Font(bold=True)
    for col, width in zip("ABCDE", (18, 18, 20, 20, 18), strict=True):
        ws.column_dimensions[col].width = width
    ws.freeze_panes = ws.cell(row=header_row + 1, column=1)
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


# --- S-53 users & roles ------------------------------------------------------------------------


def user_list(*, role: str | None = None, active: str | None = None, search: str | None = None) -> QuerySet[User]:
    # Staff accounts first: donors are many and are managed on the donor screens.
    donors_last = Case(When(role=User.Role.DONOR, then=Value(1)), default=Value(0), output_field=IntegerField())
    qs = User.objects.select_related("hospital_profile__hospital").order_by(donors_last, "role", "username")
    if role:
        qs = qs.filter(role=role)
    if active in ("1", "0"):
        qs = qs.filter(is_active=active == "1")
    if search:
        term = search.strip()
        qs = qs.filter(
            Q(username__icontains=term)
            | Q(first_name__icontains=term)
            | Q(last_name__icontains=term)
            | Q(email__icontains=term)
        )
    return qs


def user_by_id(user_id: int) -> User:
    user = User.objects.filter(pk=user_id).first()
    if user is None:
        raise NotFound("User not found.")
    return user


def pending_donors() -> QuerySet[Donor]:
    """Online sign-ups waiting for an ID check, oldest first."""
    return (
        Donor.objects.filter(verified_at__isnull=True, user__is_active=True)
        .select_related("user")
        .order_by("created_at")
    )


@dataclass(frozen=True)
class NewUser:
    username: str
    first_name: str
    last_name: str
    email: str
    role: str
    preferred_language: str
    hospital: str = ""


@dataclass(frozen=True)
class UserChanges:
    role: str | None = None
    is_active: bool | None = None
    hospital: str | None = None
    #: FR-01b: lost phone -> the next login sets up the authenticator app again.
    reset_mfa: bool = False
    #: Clear an account lockout (too many wrong passwords).
    unlock: bool = False


class UserAdminService(BaseService):
    """S-53: create (invite) users, change roles, deactivate, verify donors."""

    def _hospital(self, slug: str) -> Hospital:
        hospital = Hospital.objects.filter(slug=slug).first() if slug else None
        if hospital is None:
            raise _field_error("hospital", "Choose the hospital this requester works for.")
        return hospital

    @transaction.atomic
    def create(self, data: NewUser) -> User:
        """Create the account and email an invitation link to choose a password (no password is shown)."""
        if data.role not in ASSIGNABLE_ROLES:
            raise _field_error("role", "Choose admin, staff, lab or hospital requester.")
        if User.objects.filter(username__iexact=data.username).exists():
            raise _field_error("username", "This username is taken.")
        if User.objects.filter(email__iexact=data.email).exists():
            raise _field_error("email", "Another account uses this email.")
        hospital = self._hospital(data.hospital) if data.role == User.Role.REQUESTER else None
        user = User(
            username=data.username,
            first_name=data.first_name,
            last_name=data.last_name,
            email=data.email,
            role=data.role,
            preferred_language=data.preferred_language,
            is_staff=data.role == User.Role.ADMIN,
        )
        user.set_unusable_password()
        user.save()
        if hospital is not None:
            HospitalStaffProfile.objects.create(user=user, hospital=hospital)
        self.audit(AuditAction.USER_CREATED, target=user, role=user.role)
        # The invitation is the password-reset email: a one-time link to choose a password.
        transaction.on_commit(lambda: PasswordResetService().request_reset(email=data.email))
        return user

    @transaction.atomic
    def update(self, user: User, changes: UserChanges) -> User:
        """Change role / active flag. An admin can never demote or deactivate themselves.

        Raises:
            Conflict: own account; or a donor account's role.
        """
        user = User.objects.select_for_update().get(pk=user.pk)
        assert self.actor is not None
        if user.pk == self.actor.pk and (
            (changes.role is not None and changes.role != User.Role.ADMIN) or changes.is_active is False
        ):
            raise Conflict("You cannot remove your own admin role or deactivate yourself.", code="own_admin_role")
        before = {"role": user.role, "is_active": user.is_active}
        if changes.role is not None and changes.role != user.role:
            if user.role == User.Role.DONOR or changes.role not in ASSIGNABLE_ROLES:
                raise Conflict("Donor accounts keep the donor role.", code="donor_role_locked")
            if changes.role == User.Role.REQUESTER:
                HospitalStaffProfile.objects.update_or_create(
                    user=user, defaults={"hospital": self._hospital(changes.hospital or "")}
                )
            elif user.role == User.Role.REQUESTER:
                HospitalStaffProfile.objects.filter(user=user).delete()
            user.role = changes.role
            user.is_staff = changes.role == User.Role.ADMIN
        elif changes.hospital and user.role == User.Role.REQUESTER:
            HospitalStaffProfile.objects.update_or_create(
                user=user, defaults={"hospital": self._hospital(changes.hospital)}
            )
        if changes.is_active is not None:
            user.is_active = changes.is_active
        if changes.reset_mfa:
            user.mfa_secret, user.mfa_enabled, user.mfa_last_step = "", False, 0
            self.audit(AuditAction.MFA_RESET, target=user)
        if changes.unlock:
            user.failed_logins, user.locked_until = 0, None
        user.save(
            update_fields=[
                "role", "is_staff", "is_active", "mfa_secret", "mfa_enabled", "mfa_last_step",
                "failed_logins", "locked_until",
            ]
        )
        self.audit(
            AuditAction.USER_UPDATED, target=user, before=before, after={"role": user.role, "is_active": user.is_active}
        )
        return user

    @transaction.atomic
    def verify_donor(self, donor_code: str) -> Donor:
        donor = Donor.objects.select_for_update().filter(donor_code=donor_code).first()
        if donor is None:
            raise NotFound("Donor not found.")
        if donor.verified_at is not None:
            raise Conflict("This donor is already verified.", code="donor_already_verified")
        donor.verified_at = timezone.now()
        donor.verified_by = self.actor
        donor.save(update_fields=["verified_at", "verified_by", "updated_at"])
        self.audit(AuditAction.DONOR_VERIFIED, target=donor, donor_code=donor.donor_code)
        return donor


# --- S-54 settings -----------------------------------------------------------------------------


def current_settings() -> dict[str, object]:
    levels = {t.blood_group: t for t in StockThreshold.objects.all()}
    centre = Centre.objects.filter(is_active=True, type=Centre.Type.MAIN_CENTRE).order_by("pk").first()
    general = CentreSettings.load()
    return {
        "centre": centre,
        "alert_radius_km": general.alert_radius_km,
        "contact_phone": general.contact_phone,
        "contact_email": general.contact_email,
        "interval_days_male": general.interval_days_male,
        "interval_days_female": general.interval_days_female,
        "reminders_enabled": general.reminders_enabled,
        "agent_auto_send": general.agent_auto_send,
        "agent_auto_max_donors": general.agent_auto_max_donors,
        "agent_auto_min_level": general.agent_auto_min_level,
        "thresholds": [
            {
                "blood_group": g,
                "critical_below": levels[g].critical_below if g in levels else CRITICAL_BELOW,
                "low_below": levels[g].low_below if g in levels else LOW_BELOW,
            }
            for g in BloodGroup.values
        ],
    }


class SettingsService(BaseService):
    @transaction.atomic
    def update(self, data: dict[str, object]) -> dict[str, object]:
        """Save centre info, contact, alert radius and thresholds (each part optional)."""
        changed: list[str] = []
        centre_data = data.get("centre")
        if centre_data:
            centre = Centre.objects.filter(is_active=True, type=Centre.Type.MAIN_CENTRE).order_by("pk").first()
            if centre is None:
                raise NotFound("No centre is set up.")
            if centre_data.get("opens", centre.opens) >= centre_data.get("closes", centre.closes):  # type: ignore[union-attr]
                raise _field_error("closes", "Closing time must be after opening time.")
            for field, value in centre_data.items():  # type: ignore[union-attr]
                setattr(centre, field, value)
            centre.save()
            changed.append("centre")
        general = CentreSettings.load()
        for field in (
            "alert_radius_km", "contact_phone", "contact_email",
            "interval_days_male", "interval_days_female", "reminders_enabled",
            "agent_auto_send", "agent_auto_max_donors", "agent_auto_min_level",
        ):
            if field in data:
                setattr(general, field, data[field])
                changed.append(field)
        general.save()
        for row in data.get("thresholds") or []:  # type: ignore[union-attr]
            if row["low_below"] <= row["critical_below"]:
                raise _field_error("thresholds", f"{row['blood_group']}: 'low' must be above 'critical'.")
            StockThreshold.objects.update_or_create(
                blood_group=row["blood_group"],
                defaults={"critical_below": row["critical_below"], "low_below": row["low_below"]},
            )
            changed.append(f"threshold:{row['blood_group']}")
        self.audit(AuditAction.SETTINGS_UPDATED, target="settings", changed=changed)
        return current_settings()

    @transaction.atomic
    def save_van(self, data: dict[str, object], *, code: str | None = None) -> MobileUnit:
        """Create a van (new code) or edit one (code stays: it is printed on the van)."""
        if code is None:
            if not re.match(VAN_CODE_PATTERN, str(data.get("code", ""))):
                raise _field_error("code", "Use the format BB-MU-123.")
            if MobileUnit.objects.filter(code=data["code"]).exists():
                raise _field_error("code", "This van code already exists.")
            van = MobileUnit(code=data["code"])
        else:
            van = MobileUnit.objects.filter(code=code).first()
            if van is None:
                raise NotFound("Van not found.")
        for field in ("plate", "team_leader_en", "team_leader_ar", "registration_valid_until", "is_active"):
            if field in data:
                setattr(van, field, data[field])
        van.save()
        self.audit(AuditAction.VAN_SAVED, target=van, code=van.code, created=code is None)
        return van


# --- S-55 audit log, S-56 message log ----------------------------------------------------------


def _day_range(qs: QuerySet, field: str, date_from: date | None, date_to: date | None) -> QuerySet:
    tz = timezone.get_current_timezone()
    if date_from:
        qs = qs.filter(**{f"{field}__gte": datetime.combine(date_from, time.min, tzinfo=tz)})
    if date_to:
        qs = qs.filter(**{f"{field}__lt": datetime.combine(date_to + timedelta(days=1), time.min, tzinfo=tz)})
    return qs


def audit_log(
    *, actor: str | None = None, action: str | None = None, date_from: date | None = None, date_to: date | None = None
) -> QuerySet[AuditLog]:
    qs = AuditLog.objects.select_related("actor").order_by("-created_at", "-pk")
    if actor:
        qs = qs.filter(actor__username__iexact=actor.strip())
    if action:
        qs = qs.filter(action__startswith=action.strip())
    return _day_range(qs, "created_at", date_from, date_to)


def audit_action_groups() -> list[str]:
    """Distinct action prefixes ("donor", "unit", …) for the filter."""
    actions = AuditLog.objects.values_list("action", flat=True).distinct()
    return sorted({a.split(".")[0] for a in actions})


def message_log(
    *, status: str | None = None, channel: str | None = None, date_from: date | None = None, date_to: date | None = None
) -> QuerySet[OutboundMessage]:
    qs = OutboundMessage.objects.select_related("donor", "campaign").order_by("-created_at", "-pk")
    if status:
        qs = qs.filter(status=status)
    if channel:
        qs = qs.filter(channel=channel)
    return _day_range(qs, "created_at", date_from, date_to)


def message_counts() -> dict[str, int]:
    return dict(OutboundMessage.objects.values_list("status").annotate(n=Count("pk")))
