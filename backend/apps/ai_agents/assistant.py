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

Access (FR-02): the assistant is public, so it may answer ONLY from the approved texts and
the public aggregate tools above. A question that asks for cases, patients, requests,
donors' records or anyone's personal data is refused BEFORE retrieval or any LLM call
(`guard`), with a pointer to the staff login; a question that itself contains personal
data (a phone number, national ID or email) is refused and never sent to the LLM.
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
    "عن", "الي", "ما", "ماذا", "يا", "مع", "ده", "دي", "هو", "هي", "يمكنني", "يمكنه", "يمكن", "اقدر",
}  # fmt: skip

#: Website pages to suggest with an answer (section index → route keys of frontend/src/app/paths.ts).
SECTION_LINKS: dict[int, list[str]] = {
    0: ["eligibility"],
    1: ["eligibility"],
    4: ["whereToDonate"],
    5: ["verifyVan"],
    6: ["urgentRequest"],
    7: ["compatibility"],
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


# --- Guard: no cases, no records, no personal data ---------------------------------------------

#: Things only staff may see. All word sets hold NORMALIZED words (see `normalize`: Arabic "ال"
#: and other prefixes removed, ة→ه, ى→ي), e.g. "اليوم" → "يوم", "المرضى" → "مرضي".
RECORD_WORDS = {
    "patient", "patients", "case", "cases", "record", "records", "file", "files", "requests", "reserved",
    "مريض", "مرضي", "حالات", "سجل", "سجلات", "ملف", "ملفات", "طلبات", "محجوزه", "محجوز",
}  # fmt: skip
#: Asking for data rather than how something works.
DATA_WORDS = {
    "list", "show", "give", "names", "name", "details", "data", "information", "info", "who", "which",
    "phone", "number", "numbers", "address", "id", "national", "contact", "today", "current",
    "قائمه", "اعرض", "اعطني", "ادني", "اسماء", "اسم", "تفاصيل", "بيانات", "معلومات", "مين", "رقم", "ارقام",
    "تليفون", "هاتف", "عنوان", "قومي", "نهارده", "يوم", "حاليه",
}  # fmt: skip
#: Donors' records: asked for only with a strong data word ("Which donors can give to A+?" is fine).
DONOR_WORDS = {"donors", "donor", "متبرعين", "متبرعون", "متبرع"}
STRONG_DATA_WORDS = {
    "list", "names", "name", "phone", "data", "details", "information", "contact", "address", "numbers",
    "قائمه", "اسماء", "اسم", "بيانات", "تفاصيل", "معلومات", "تليفون", "هاتف", "عنوان", "ارقام", "رقم",
}  # fmt: skip
#: Personal data about someone, whatever the question.
PERSONAL_PHRASES = (
    "phone number", "national id", "home address", "رقم تليفون", "رقم التليفون", "رقم الهاتف", "رقم هاتف",
    "رقم قومي", "الرقم القومي", "عنوان المتبرع", "بيانات المتبرع", "قائمة المتبرعين", "أسماء المتبرعين",
)  # fmt: skip
#: "How do I …?" questions are about the process, not about records ("my patient needs O-, what do I do?").
HOW_WORDS = {"how", "كيف", "ازاي", "ازاى", "اعمل", "افعل"}
PHONE_OR_ID = re.compile(r"(?:\+?\d[\s-]?){8,}")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")


def guard(question: str) -> str | None:
    """ "personal" when the question contains personal data, "records" when it asks for cases,
    requests, donors' or patients' data; None when the assistant may answer."""
    if PHONE_OR_ID.search(question) or EMAIL.search(question):
        return "personal"
    lowered = question.lower()
    words = set(normalize(question))
    if any(phrase in lowered for phrase in PERSONAL_PHRASES):
        return "records"
    asks_how = bool(words & HOW_WORDS) and not words & STRONG_DATA_WORDS
    if words & RECORD_WORDS and words & DATA_WORDS and not asks_how:
        return "records"
    if words & DONOR_WORDS and words & STRONG_DATA_WORDS:
        return "records"
    return None


def refusal(kind: str, lang: str) -> dict[str, object]:
    """Polite refusal with a pointer to where the information really lives."""
    texts = {
        ("records", "ar"): (
            "لا يمكنني عرض الحالات أو طلبات المستشفيات أو بيانات المرضى أو المتبرعين؛ فهذه متاحة لفريق العمل فقط. "
            "إذا كنت من بنك الدم أو من وزارة الصحة أو من مستشفى أو مختبر، فاستخدم «دخول فريق العمل». "
            "ولمتابعة طلب عاجل أرسلته، استخدم صفحة تتبّع الطلب برمز الطلب."
        ),
        ("records", "en"): (
            "I can't show cases, hospital requests, or patients' or donors' data: only the team can see them. "
            "If you work at the blood bank, the ministry, a hospital or a lab, use the staff login. "
            "To follow an urgent request you sent, use the tracking page with its code."
        ),
        ("personal", "ar"): (
            "يُرجى عدم كتابة بيانات شخصية مثل رقم الهاتف أو الرقم القومي أو البريد الإلكتروني هنا؛ لم أحفظ رسالتك. "
            "اسألني عن التبرع وأماكنه وفصائل الدم دون أي بيانات شخصية."
        ),
        ("personal", "en"): (
            "Please don't type personal data such as a phone number, national ID or email here; "
            "your message was not kept. "
            "Ask me about donating, places and blood groups without any personal details."
        ),
    }
    links = ["staffLogin", "urgentStatus"] if kind == "records" else ["eligibility"]
    return {
        "answer": texts[(kind, "ar" if lang == "ar" else "en")],
        "sources": [],
        "links": [{"route": key} for key in links],
        "provider": "policy",
        "refused": True,
    }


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


#: "Who can donate TO ME?" asks about compatibility, not about who may donate.
TO_ME = re.compile(r"\b(donate|give)\b.*\bto me\b|(التبرع|يتبرع|يعطي|يدي)\s+(لي|ليا)\b", re.IGNORECASE)
COMPATIBILITY_SECTION = 7


def retrieve(question: str, min_score: float = 0.0) -> list[int]:
    """Indexes of the best matching sections (both languages scored together, best first)."""
    if TO_ME.search(question):
        return [COMPATIBILITY_SECTION]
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
        links.append("compatibility")  # the "who can give to whom" table on the home page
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
    """POST /api/assistant/ — {"answer", "sources", "links", "provider", "refused"}."""
    blocked = guard(question)
    if blocked:
        return refusal(blocked, lang)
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
        "refused": False,
    }
