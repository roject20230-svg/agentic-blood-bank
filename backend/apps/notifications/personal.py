"""The words each donor receives: their name, their group, and WHERE to go (FR-37, FR-47).

A donor should not have to open the website to understand the message, so it names the centre
where they last donated, with its address. A donor whose last place was a van stop (vans move)
or who never donated is sent to the main centre.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass

from django.conf import settings

from apps.donors.models import Donation, Donor
from apps.places.models import Centre


@dataclass(frozen=True)
class Place:
    en: str
    ar: str
    #: True when it is the centre where this donor last donated.
    familiar: bool


def _named(name: str, address: str) -> str:
    return f"{name} ({address})" if address else name


def places_for(donors: Iterable[Donor]) -> dict[int, Place]:
    """{donor id: the centre to send them to}. Two queries, whatever the number of donors."""
    centres = list(Centre.objects.filter(is_active=True).order_by("pk"))
    by_name = {name: c for c in centres for name in (c.name_en, c.name_ar)}
    main = next((c for c in centres if c.type == Centre.Type.MAIN_CENTRE), None)
    last_label: dict[int, str] = {}
    ids = [d.pk for d in donors]
    for donor_id, label in (
        Donation.objects.filter(donor_id__in=ids).order_by("donated_on", "pk").values_list("donor_id", "place_label")
    ):
        last_label[donor_id] = label
    result = {}
    for donor_id in ids:
        known = by_name.get(last_label.get(donor_id, ""))
        centre = known or main
        if centre is None:
            result[donor_id] = Place("the main blood bank centre", "المركز الرئيسي لبنك الدم", False)
        else:
            result[donor_id] = Place(
                _named(centre.name_en, centre.address_en), _named(centre.name_ar, centre.address_ar), known is not None
            )
    return result


def stop_line(lang: str) -> str:
    """Every message says how to stop them (FR-11)."""
    link = f"{settings.FRONTEND_URL}/{lang}/dashboard/donor/preferences"
    return f"لإيقاف هذه الرسائل: {link}" if lang == "ar" else f"To stop these messages: {link}"


def shortage_body(donor: Donor, needed: str, place: Place, lang: str) -> str:
    """The donor's blood is needed now: why, where to go."""
    name, mine = donor.user.first_name, donor.blood_group
    if lang == "ar":
        why = f"فصيلة دمك {mine} مطلوبة الآن" + ("." if mine == needed else f" لمرضى فصيلة {needed}.")
        there = "، حيث تبرعت آخر مرة" if place.familiar else ""
        return (
            f"مرحبًا {name}، {why} المخزون منخفض وتبرعك ضروري.\n"
            f"يُرجى التوجّه في أقرب وقت إلى: {place.ar}{there}.\n"
            f"أحضر بطاقتك وتناول وجبة قبل الحضور.\n{stop_line(lang)}"
        )
    why = f"your blood group {mine} is needed now" + ("." if mine == needed else f" for {needed} patients.")
    there = ", where you last donated" if place.familiar else ""
    return (
        f"Hello {name}, {why} The stock is low and your donation matters.\n"
        f"Please go as soon as you can to: {place.en}{there}.\n"
        f"Bring your ID card and eat before you come.\n{stop_line(lang)}"
    )


def reminder_body(donor: Donor, place: Place, lang: str) -> str:
    """The waiting time is over: the donor may give blood again."""
    name = donor.user.first_name
    if lang == "ar":
        there = "، حيث تبرعت آخر مرة" if place.familiar else ""
        return (
            f"مرحبًا {name}، انتهت مدة الانتظار ويمكنك التبرع بالدم مرة أخرى من اليوم.\n"
            f"ننتظرك في: {place.ar}{there}.\n{stop_line(lang)}"
        )
    there = ", where you last donated" if place.familiar else ""
    return (
        f"Hello {name}, your waiting time is over: you can donate blood again from today.\n"
        f"See you at: {place.en}{there}.\n{stop_line(lang)}"
    )
