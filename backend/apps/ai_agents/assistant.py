"""Website assistant (chatbot) — FR-61, agents 2, 6, 13, 18 of the list.

Answers public questions ("Can I donate?", "Where is the nearest van?", "Is O− needed?")
in the visitor's language. It is a small RAG pipeline that costs nothing:

1. Retrieve: score the approved answers in knowledge/en.md + ar.md against the question
   (keyword search in both languages; sections are aligned, so a question in Arabic finds
   the same section as one in English).
2. Tools: read LIVE public data when the question asks for it — which groups are needed
   (FR-55, statuses only), today's official places, and the blood-group compatibility table.
3. Generate: the LLM (llm.py) writes a short answer from ONLY those texts and numbers.
   With no LLM, the best approved text and the live data are returned as they are.

Safety: no personal data is read or stored; the question is not logged; medical decisions
are always left to the staff (the answer says so); emergencies point to 123 and the
urgent-request page, never to a phone number posted online.
"""

from __future__ import annotations

import json
import math
import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from django.utils import timezone

from . import llm

KNOWLEDGE = Path(__file__).resolve().parent / "knowledge"
MAX_SECTIONS = 2
MIN_SCORE = 2.0

DONATE_WORDS = {"donate", "donating", "donor", "اتبرع", "تبرع", "يتبرع", "التبرع"}
#: Words too common to tell sections apart.
STOPWORDS = {
    "can", "do", "you", "the", "is", "to", "my", "if", "what", "how", "who", "me", "it", "on", "for", "of", "in",
    "and", "am", "are", "an", "be", "does", "your", "with", "at", "or", "this", "that", "blood", "donate", "im",
    "انا", "هل", "في", "من", "علي", "ممكن", "عايز", "عاوز", "كل", "دم", "تبرع", "اتبرع", "ايه", "اي", "او", "لو",
    "عن", "الي", "ما", "ماذا", "يا", "مع", "ده", "دي", "هو", "هي",
}  # fmt: skip

#: Website pages to suggest with an answer (section index → route keys of frontend/src/app/paths.ts).
SECTION_LINKS: dict[int, list[str]] = {
    0: ["eligibility"],
    1: ["eligibility"],
    4: ["whereToDonate"],
    5: ["verifyVan"],
    6: ["urgentRequest"],
    9: ["donorSignup"],
    10: ["privacy"],
}

STOCK_WORDS = {
    "stock", "shortage", "needed", "need", "needs", "low", "inventory", "available", "supply",
    "مخزون", "نقص", "ناقص", "ناقصه", "محتاج", "محتاجين", "تحتاجون", "متوفر", "متاح", "احتياج", "مطلوب", "مطلوبه",
}  # fmt: skip
PLACE_WORDS = {
    "where", "place", "places", "near", "nearest", "centre", "center", "location", "open", "today",
    "فين", "اين", "مكان", "اماكن", "مركز", "قريب", "اقرب", "مواعيد", "النهارده", "اليوم",
}  # fmt: skip
COMPAT_WORDS = {
    "give", "receive", "compatible", "compatibility", "universal", "transfuse",
    "يعطي", "يدي", "يستقبل", "ياخد", "ياخذ", "توافق", "متوافق", "يناسب",
}  # fmt: skip
GROUP_RE = re.compile(r"\b(ab|a|b|o)\s*(\+|-|−|positive|negative|pos|neg)", re.IGNORECASE)
AR_GROUP_RE = re.compile(r"\b(ab|a|b|o)\s*(موجب|سالب)", re.IGNORECASE)

SYSTEM = (
    "You are the assistant on the website of an official blood bank in Egypt. "
    "Answer the visitor's question in {language}, in 2 to 5 short sentences, using ONLY the approved texts "
    "and live data you are given. If they do not contain the answer, say you are not sure and suggest "
    "contacting the blood bank centre. Never diagnose, never give medical advice beyond the approved texts; "
    "the final decision to donate is always made by the staff on the day. Never ask for personal data. "
    "For an emergency, point to the ambulance (123) and the website's urgent request page. Plain text, no markdown."
)


@dataclass(frozen=True)
class Section:
    title: str
    body: str
    tokens: frozenset[str]
    title_tokens: frozenset[str]


_AR_DIACRITICS = re.compile(r"[ً-ْـ]")
_AR_PREFIXES = ("وال", "بال", "فال", "كال", "لل", "ال")


def normalize(text: str) -> list[str]:
    """Lower-case words, Arabic letters unified (أإآ→ا, ة→ه, ى→ي), common prefixes removed."""
    text = _AR_DIACRITICS.sub("", text.lower())
    text = text.translate(str.maketrans({"أ": "ا", "إ": "ا", "آ": "ا", "ة": "ه", "ى": "ي", "−": "-"}))
    words = []
    for word in re.findall(r"[\w+-]+", text):
        word = word.strip("-")
        for prefix in _AR_PREFIXES:
            if word.startswith(prefix) and len(word) - len(prefix) >= 3:
                word = word[len(prefix) :]
                break
        if len(word) >= 2:
            words.append(word)
    return words


@cache
def sections(lang: str) -> tuple[Section, ...]:
    """The approved answers of one language, in file order (en.md and ar.md are aligned)."""
    text = (KNOWLEDGE / f"{lang}.md").read_text(encoding="utf-8")
    out = []
    for block in text.split("\n## ")[1:]:
        title, _, rest = block.partition("\n")
        lines = rest.strip().splitlines()
        keywords = lines[0].removeprefix("keywords:") if lines and lines[0].startswith("keywords:") else ""
        body = "\n".join(lines[1:] if keywords else lines).strip()
        title_tokens = frozenset(normalize(f"{title} {keywords}"))
        out.append(Section(title.strip(), body, frozenset(normalize(body)) | title_tokens, title_tokens))
    return tuple(out)


@cache
def _idf(lang: str) -> dict[str, float]:
    """Rare words count more than words found in every section (simple TF-IDF weighting)."""
    secs = sections(lang)
    df: dict[str, int] = {}
    for section in secs:
        for word in section.tokens:
            df[word] = df.get(word, 0) + 1
    return {w: math.log((len(secs) + 1) / (n + 0.5)) for w, n in df.items()}


def retrieve(question: str, min_score: float = 0.0) -> list[int]:
    """Indexes of the best matching sections (both languages scored together, best first)."""
    all_words = set(normalize(question))
    words = all_words - STOPWORDS
    scores: dict[int, float] = {}
    for lang in ("en", "ar"):
        idf = _idf(lang)
        for i, section in enumerate(sections(lang)):
            score = sum(idf[w] * (2 if w in section.title_tokens else 1) for w in words if w in section.tokens)
            scores[i] = scores.get(i, 0.0) + score
    best = max(scores.values(), default=0.0)
    if best < MIN_SCORE and all_words & DONATE_WORDS:
        return [0]  # "can I donate…?" with no other clue: the eligibility answer
    floor = max(MIN_SCORE, min_score, best / 2)
    ranked = sorted(((s, i) for i, s in scores.items() if s >= floor), reverse=True)
    return [i for _, i in ranked][:MAX_SECTIONS]


def _group(question: str) -> str | None:
    match = GROUP_RE.search(question)
    if match:
        sign = "+" if match.group(2).lower() in ("+", "positive", "pos") else "-"
        return f"{match.group(1).upper()}{sign}"
    match = AR_GROUP_RE.search(question)
    if match:
        return f"{match.group(1).upper()}{'+' if match.group(2) == 'موجب' else '-'}"
    return None


def wants_stock(question: str) -> bool:
    """A question about which groups are needed now (or a bare blood group)."""
    words = set(normalize(question))
    bare_group = _group(question) and not words & (PLACE_WORDS | COMPAT_WORDS)
    return bool(words & STOCK_WORDS or bare_group)


def live_data(question: str, lang: str) -> tuple[list[str], list[str]]:
    """(facts, route keys) from the public tools the question asks for."""
    from apps.core.compatibility import red_cell_table
    from apps.inventory.selectors import blood_needs
    from apps.places.selectors import place_list

    words = set(normalize(question))
    facts: list[str] = []
    links: list[str] = []
    group = _group(question)
    if wants_stock(question):
        needs = blood_needs()
        if lang == "ar":
            names = {"critical": "حرج", "low": "منخفض"}
            facts.append(
                "الفصائل المطلوبة الآن: " + "، ".join(f"{n['blood_group']} ({names[n['status']]})" for n in needs)
                if needs
                else "كل الفصائل في مستوى آمن اليوم."
            )
        else:
            facts.append(
                "Blood groups needed now: " + ", ".join(f"{n['blood_group']} ({n['status']})" for n in needs)
                if needs
                else "Every blood group is at a safe level today."
            )
    if words & PLACE_WORDS:
        rows = place_list(today=timezone.localdate())[:5]
        for row in rows:
            when = row.date.isoformat() if row.date else ("يوميًا" if lang == "ar" else "daily")
            facts.append(f"{row.name[lang]} — {row.address[lang]} — {when} {row.opens}–{row.closes}")
        links.append("whereToDonate")
    if group:
        table = red_cell_table()
        if lang == "ar":
            facts.append(
                f"فصيلة {group} تستقبل كرات الدم الحمراء من: {'، '.join(table['receive_from'][group])}؛ "
                f"وتعطي إلى: {'، '.join(table['give_to'][group])}."
            )
        else:
            facts.append(
                f"Group {group} can receive red cells from: {', '.join(table['receive_from'][group])}; "
                f"and give to: {', '.join(table['give_to'][group])}."
            )
    return facts, links


def fallback_text(lang: str) -> str:
    if lang == "ar":
        return (
            "يمكنني مساعدتك في: من يستطيع التبرع، وأماكن التبرع، والتحقق من العربات، وطلب الدم العاجل، "
            "وفصائل الدم. لأي سؤال آخر تواصل مع مركز بنك الدم."
        )
    return (
        "I can help with: who can donate, where to donate, checking a van, urgent blood requests and "
        "blood groups. For anything else, please contact the blood bank centre."
    )


def answer(question: str, lang: str) -> dict[str, object]:
    """POST /api/assistant/ — {"answer", "sources", "links", "provider"}."""
    facts, links = live_data(question, lang)
    # A stock question ("Is O- needed?") is answered by the live data; only a clearly
    # matching approved text is added to it.
    found = retrieve(question, min_score=3 * MIN_SCORE if wants_stock(question) else 0.0)
    texts = [sections(lang)[i] for i in found]
    for i in found:
        links.extend(SECTION_LINKS.get(i, []))
    links = list(dict.fromkeys(links))[:3]

    provider = "template"
    reply = ""
    if texts or facts:
        prompt = json.dumps(
            {
                "question": question,
                "approved_texts": [{"title": s.title, "text": s.body} for s in texts],
                "live_data": facts,
            },
            ensure_ascii=False,
        )
        language = "Modern Standard Arabic" if lang == "ar" else "English"
        result = llm.complete(SYSTEM.format(language=language), prompt)
        if result is not None:
            reply, provider = result.text.strip()[:1200], result.provider
        else:
            reply = "\n".join([*(texts[:1] and [texts[0].body]), *facts])
    if not reply:
        reply = fallback_text(lang)
    return {
        "answer": reply,
        "sources": [s.title for s in texts],
        "links": [{"route": key} for key in links],
        "provider": provider,
    }
