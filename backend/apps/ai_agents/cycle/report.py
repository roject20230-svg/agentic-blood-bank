"""Reports agent — daily briefing and data analysis (agents 21, 22 of the list; FR-35).

The facts (numbers) are computed here by code; the LLM only turns them into a short,
readable briefing in English and Arabic. If no LLM answers, a written template is used,
so the briefing exists every day even with no internet or no API key.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

from .outreach import _ar

SYSTEM = (
    "You are the reporting assistant of a hospital blood bank in Egypt. "
    "Write a short daily briefing for the blood bank staff from the JSON facts you receive. "
    "Use ONLY the numbers in the facts; never invent numbers, names or medical advice. "
    "Mention the groups at risk first, then wasted/expiring units, then one practical tip. "
    "Return a JSON object with two keys: \"en\" (English, at most 90 words) and "
    "\"ar\" (Modern Standard Arabic, at most 90 words). Plain text inside, no markdown."
)

LlmJson = Callable[[str, str], "tuple[dict, Any] | None"]


def facts(assessments: list[dict[str, Any]], decisions: list[dict[str, Any]], context: dict[str, Any]) -> dict:
    """The aggregate numbers behind today's run (stored with the run; safe for an LLM)."""
    return {
        "date": context["today"],
        "forecast_model": context.get("forecast_model"),
        "total_available": sum(a["available"] for a in assessments),
        "groups_at_risk": [
            {
                "group": a["blood_group"],
                "level": a["level"],
                "days_of_cover": a["days_of_cover"],
                "shortage_on": a["shortage_on"],
            }
            for a in assessments
            if a["level"] in ("critical", "high")
        ],
        "groups_to_watch": [a["blood_group"] for a in assessments if a["level"] == "medium"],
        "expiring_surplus": {a["blood_group"]: a["expiring_surplus"] for a in assessments if a["expiring_surplus"]},
        "outreach_proposed": [d["blood_group"] for d in decisions if d["action"] == "propose_outreach"],
        "staff_notices": len([d for d in decisions if d["action"] == "notify_staff"]),
    }


def template(f: dict) -> dict[str, str]:
    """The briefing without an LLM."""
    risk = f["groups_at_risk"]
    if risk:
        parts_en = [f"{r['group']} ({r['days_of_cover']} days)" for r in risk]
        parts_ar = [f"{r['group']} ({_ar(r['days_of_cover'])} يوم)" for r in risk]
        en = f"Groups at risk today: {', '.join(parts_en)}."
        ar = f"الفصائل المعرضة للنقص اليوم: {'، '.join(parts_ar)}."
    else:
        en, ar = "No blood group is at risk today.", "لا توجد فصيلة معرضة للنقص اليوم."
    if f["outreach_proposed"]:
        en += f" Donor outreach proposed for {', '.join(f['outreach_proposed'])}; it waits for staff approval."
        ar += f" تم اقتراح التواصل مع متبرعي {'، '.join(f['outreach_proposed'])} وهو بانتظار موافقة الموظفين."
    if f["expiring_surplus"]:
        groups = ", ".join(f["expiring_surplus"])
        en += f" Units likely to expire unused: {groups}. Issue them first."
        ar += f" وحدات قد تنتهي صلاحيتها دون استخدام: {groups}. اصرفها أولًا."
    if f["groups_to_watch"]:
        en += f" Watch: {', '.join(f['groups_to_watch'])}."
        ar += f" تحت المتابعة: {'، '.join(f['groups_to_watch'])}."
    en += f" Total available: {f['total_available']} units."
    ar += f" إجمالي الوحدات المتاحة: {_ar(f['total_available'])} وحدة."
    return {"en": en, "ar": ar}


def write(f: dict, llm_json: LlmJson | None) -> tuple[dict[str, str], dict[str, str]]:
    """(briefing, llm info). Falls back to the template when the LLM is missing or answers badly."""
    if llm_json is not None:
        result = llm_json(SYSTEM, json.dumps(f, ensure_ascii=False))
        if result is not None:
            data, answer = result
            en, ar = str(data.get("en") or "").strip(), str(data.get("ar") or "").strip()
            if en and ar:
                return {"en": en[:2000], "ar": ar[:2000]}, {"provider": answer.provider, "model": answer.model}
    return template(f), {"provider": "template", "model": ""}
