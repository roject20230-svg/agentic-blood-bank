"""Donor Outreach agent — donor matching, emergency call and campaigns (agents 7, 11, 20 of the list).

It decides WHICH groups need donors now and writes WHY, in English and Arabic.
It does not pick donors (the API does that with fixed, tested rules: compatible group,
consent, 90 days since last donation) and it never sends anything: every proposal is a
draft that a staff member approves on the Outreach screen (FR-34, FR-47).
"""

from __future__ import annotations

from typing import Any

from .watch import CRITICAL_DAYS

#: Same cooldown as the API (apps/ai_agents/agents.py): do not tire the same donors.
COOLDOWN_DAYS = 3
MAX_PROPOSALS = 4

AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")


def _ar(value: object) -> str:
    return str(value).translate(AR_DIGITS)


def reason(row: dict[str, Any]) -> dict[str, str]:
    """The sentence staff read next to the proposal."""
    g, cover, need = row["blood_group"], row["days_of_cover"], row["daily_need"]
    if cover is None:
        return {
            "en": f"{g}: {row['available']} units in stock and no recent use to forecast from.",
            "ar": f"فصيلة {g}: {_ar(row['available'])} وحدة في المخزون ولا يوجد استخدام حديث للتوقع.",
        }
    en = f"{g}: {row['free']} free units ≈ {cover} days of use (about {need} units/day expected)."
    ar = f"فصيلة {g}: {_ar(row['free'])} وحدة متاحة تكفي نحو {_ar(cover)} يوم (المتوقع {_ar(need)} وحدة يوميًا)."
    if row["shortage_on"]:
        en += f" Shortage expected from {row['shortage_on']}."
        ar += f" النقص متوقع بدءًا من {_ar(row['shortage_on'])}."
    if row.get("urgent_open"):
        en += f" {row['urgent_open']} urgent request(s) for this group are open."
        ar += f" توجد طلبات عاجلة مفتوحة لهذه الفصيلة ({_ar(row['urgent_open'])})."
    if row.get("below_minimum"):
        minimum = row.get("critical_below")
        en += f" Below its minimum stock level ({minimum} units): rare groups take long to collect."
        ar += f" المخزون أقل من الحد الأدنى ({_ar(minimum)} وحدة)، والفصائل النادرة يصعب جمعها سريعًا."
    return {"en": en, "ar": ar}


def plan(assessments: list[dict[str, Any]], context: dict[str, Any]) -> list[dict[str, Any]]:
    """Decisions for the groups at risk (critical/high → outreach; medium → watch note)."""
    by_group = {g["blood_group"]: g for g in context["groups"]}
    decisions: list[dict[str, Any]] = []
    proposals = 0
    for row in assessments:
        group = by_group[row["blood_group"]]
        data = {k: row[k] for k in ("available", "free", "daily_need", "days_of_cover", "shortage_on")}
        if row["level"] in ("critical", "high"):
            data["donors_available"] = group.get("donors_available", 0)
            last = group.get("days_since_last_outreach")
            if last is not None and last < COOLDOWN_DAYS:
                why = reason(row)
                decisions.append(
                    {
                        "agent": "donor_outreach",
                        "action": "note",
                        "level": row["level"],
                        "blood_group": row["blood_group"],
                        "reason": {
                            "en": f"{why['en']} Donors were contacted "
                            f"{'today' if last == 0 else f'{last} day(s) ago'}, so no new campaign yet.",
                            "ar": f"{why['ar']} تم التواصل مع المتبرعين "
                            f"{'اليوم' if last == 0 else f'منذ {_ar(last)} يوم'}، لذلك لا حملة جديدة الآن.",
                        },
                        "data": data,
                    }
                )
            elif not group.get("donors_available"):
                why = reason(row)
                decisions.append(
                    {
                        "agent": "donor_outreach",
                        "action": "notify_staff",
                        "level": row["level"],
                        "blood_group": row["blood_group"],
                        "reason": {
                            "en": f"{why['en']} No eligible donor can be contacted: plan a campaign or a transfer.",
                            "ar": f"{why['ar']} لا يوجد متبرع مؤهل للتواصل: خطّط لحملة تبرع أو نقل وحدات.",
                        },
                        "data": data,
                    }
                )
            elif proposals < MAX_PROPOSALS:
                proposals += 1
                decisions.append(
                    {
                        "agent": "donor_outreach",
                        "action": "propose_outreach",
                        "level": row["level"],
                        "blood_group": row["blood_group"],
                        "reason": reason(row),
                        "data": data,
                    }
                )
        elif row["level"] == "medium":
            why = reason(row)
            decisions.append(
                {
                    "agent": "inventory_watch",
                    "action": "note",
                    "level": "medium",
                    "blood_group": row["blood_group"],
                    "reason": {
                        "en": f"{why['en']} Watching; no action needed today.",
                        "ar": f"{why['ar']} تحت المتابعة؛ لا إجراء مطلوب اليوم.",
                    },
                    "data": data,
                }
            )
    return decisions


def expiry_notices(assessments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Inventory Watch: units that will expire before they are needed (waste → use first or transfer)."""
    notices = []
    for row in assessments:
        surplus = row["expiring_surplus"]
        if surplus and row["level"] not in ("critical",) and (row["days_of_cover"] or 99) > CRITICAL_DAYS:
            g = row["blood_group"]
            notices.append(
                {
                    "agent": "inventory_watch",
                    "action": "notify_staff",
                    "level": "medium",
                    "blood_group": g,
                    "reason": {
                        "en": f"{g}: {row['expiring_7_days']} units expire within 7 days but only about "
                        f"{round(row['daily_need'] * 7)} will be used. Issue them first or offer them to a partner hospital.",
                        "ar": f"فصيلة {g}: تنتهي صلاحية {_ar(row['expiring_7_days'])} وحدة خلال ٧ أيام، والمتوقع "
                        f"استخدام نحو {_ar(round(row['daily_need'] * 7))} فقط. اصرفها أولًا أو اعرضها على مستشفى شريك.",
                    },
                    "data": {"expiring_7_days": row["expiring_7_days"], "surplus": surplus},
                }
            )
    return notices
