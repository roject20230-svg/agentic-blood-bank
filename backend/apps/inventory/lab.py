"""Lab screening (S-40, S-41; FR-24): the queue of units waiting for tests and the result form.

The lab never sees who donated a unit: only the unit number, group, component
and dates. Recording a result releases the unit to stock (pass) or discards it
(with a reason), so inventory follows automatically, and an audit entry is written.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from django.db import transaction
from django.db.models import Case, Count, IntegerField, Q, QuerySet, Value, When

from apps.core.exceptions import Conflict, NotFound, ValidationFailed
from apps.core.services import BaseService

from .models import BloodUnit, ScreeningResult
from .selectors import blood_needs
from .services import InventoryService


class AuditAction:
    SCREENING_RECORDED = "lab.screening_recorded"
    DONOR_GROUP_CONFIRMED = "donor.blood_group_confirmed"


#: Queue orders the lab can choose; "urgency" is the default.
QUEUE_ORDERS = {
    "urgency": ("need_rank", "collected_on", "unit_number"),
    "collected_on": ("collected_on", "unit_number"),
    "-collected_on": ("-collected_on", "unit_number"),
    "expires_on": ("expires_on", "unit_number"),
}


def _need_by_group() -> dict[str, str]:
    return {row["blood_group"]: row["status"] for row in blood_needs()}


def screening_queue(
    *, blood_group: str | None = None, component: str | None = None, search: str | None = None, order: str = "urgency"
) -> QuerySet[BloodUnit]:
    """S-40: units in quarantine. Urgency order = groups in critical, then low stock, then the longest waiting."""
    needs = _need_by_group()
    critical = [g for g, s in needs.items() if s == "critical"]
    low = [g for g, s in needs.items() if s == "low"]
    qs = BloodUnit.objects.filter(status=BloodUnit.Status.QUARANTINE, screening__isnull=True).annotate(
        need_rank=Case(
            When(blood_group__in=critical, then=Value(0)),
            When(blood_group__in=low, then=Value(1)),
            default=Value(2),
            output_field=IntegerField(),
        )
    )
    if blood_group:
        qs = qs.filter(blood_group=blood_group)
    if component:
        qs = qs.filter(component=component)
    if search:
        qs = qs.filter(unit_number__icontains=search.strip())
    return qs.order_by(*QUEUE_ORDERS.get(order, QUEUE_ORDERS["urgency"]))


def need_of(unit: BloodUnit, needs: dict[str, str]) -> str | None:
    """"critical" / "low" when the unit's group is short in stock, else None."""
    return needs.get(unit.blood_group)


def lab_unit(unit_number: str) -> BloodUnit:
    """One unit by number (with its screening, if any). Raises NotFound."""
    unit = BloodUnit.objects.select_related("screening").filter(unit_number=unit_number).first()
    if unit is None:
        raise NotFound("No unit has this number.")
    return unit


def recent_results(*, decision: str | None = None) -> QuerySet[ScreeningResult]:
    """Results recorded by the lab, newest first."""
    qs = ScreeningResult.objects.select_related("unit")
    if decision:
        qs = qs.filter(decision=decision)
    return qs


def lab_summary(today: date) -> dict[str, object]:
    """KPI cards on S-40."""
    waiting = BloodUnit.objects.filter(status=BloodUnit.Status.QUARANTINE, screening__isnull=True)
    oldest = waiting.order_by("collected_on").values_list("collected_on", flat=True).first()
    counts = ScreeningResult.objects.filter(created_at__date=today).aggregate(
        tested=Count("pk"),
        passed=Count("pk", filter=Q(decision=ScreeningResult.Decision.PASS)),
        discarded=Count("pk", filter=Q(decision=ScreeningResult.Decision.DISCARD)),
    )
    return {
        "waiting": waiting.count(),
        "oldest_waiting_days": (today - oldest).days if oldest else 0,
        "tested_today": counts["tested"],
        "passed_today": counts["passed"],
        "discarded_today": counts["discarded"],
    }


@dataclass(frozen=True)
class ScreeningInput:
    """Validated S-41 form."""

    hiv: str
    hbv: str
    hcv: str
    syphilis: str
    malaria: str
    confirmed_group: str
    decision: str
    discard_reason: str = ""

    @property
    def reactive(self) -> list[str]:
        return [m for m in ScreeningResult.MARKERS if getattr(self, m) == ScreeningResult.Marker.REACTIVE]


def _field_error(field: str, message: str) -> ValidationFailed:
    return ValidationFailed(details={"fields": {field: [message]}})


class LabService(BaseService):
    """Record screening results (S-41)."""

    @transaction.atomic
    def record(self, unit: BloodUnit, data: ScreeningInput) -> ScreeningResult:
        """Save the results, then release (pass) or discard the unit, and audit it.

        The confirmed group replaces the group typed at collection, and fills in
        (or corrects) the donor's group so later outreach uses the lab's result.

        Raises:
            ValidationFailed: pass with a reactive marker; discard without a reason.
            Conflict: the unit is not waiting for screening.
        """
        reason = data.discard_reason.strip()
        if data.decision == ScreeningResult.Decision.PASS and data.reactive:
            raise _field_error("decision", "A unit with a reactive marker must be discarded.")
        if data.decision == ScreeningResult.Decision.DISCARD and not reason:
            raise _field_error("discard_reason", "A reason is required to discard a unit.")

        # Lock only the unit row: Postgres cannot lock the nullable side of the donation join.
        unit = BloodUnit.objects.select_for_update(of=("self",)).select_related("donation__donor").get(pk=unit.pk)
        if unit.status != BloodUnit.Status.QUARANTINE or ScreeningResult.objects.filter(unit=unit).exists():
            raise Conflict("This unit is not waiting for screening.", code="unit_not_in_quarantine")

        result = ScreeningResult.objects.create(
            unit=unit,
            hiv=data.hiv,
            hbv=data.hbv,
            hcv=data.hcv,
            syphilis=data.syphilis,
            malaria=data.malaria,
            confirmed_group=data.confirmed_group,
            decision=data.decision,
            discard_reason=reason[:200] if data.decision == ScreeningResult.Decision.DISCARD else "",
            recorded_by=self.actor,
        )

        group_changed = unit.blood_group != data.confirmed_group
        if group_changed:
            unit.blood_group = data.confirmed_group
            unit.save(update_fields=["blood_group", "updated_at"])
        donor = unit.donation.donor if unit.donation else None
        if donor is not None and donor.blood_group != data.confirmed_group:
            previous = donor.blood_group
            donor.blood_group = data.confirmed_group
            donor.save(update_fields=["blood_group", "updated_at"])
            self.audit(AuditAction.DONOR_GROUP_CONFIRMED, target=donor, before=previous, after=data.confirmed_group)

        inventory = InventoryService(actor=self.actor)
        if data.decision == ScreeningResult.Decision.PASS:
            inventory.release(unit)
        else:
            inventory.discard(unit, reason=f"Screening: {reason}")

        self.audit(
            AuditAction.SCREENING_RECORDED,
            target=unit,
            unit_number=unit.unit_number,
            decision=data.decision,
            reactive=data.reactive,
            group_changed=group_changed,
        )
        result.unit.refresh_from_db()
        return result
