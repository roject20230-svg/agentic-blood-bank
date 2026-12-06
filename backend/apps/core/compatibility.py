"""ABO/Rh compatibility rules used to suggest units and to target donors.

Why it exists: issuing the wrong group can kill a patient, so the rule lives in
one tested place. Red cells (and whole blood) follow red-cell compatibility;
plasma follows the reverse (plasma) rule. Platelets use the red-cell table
here (simplified, conservative); the lab can override on the day.
"""

from __future__ import annotations

from typing import Literal

Component = Literal["whole", "rbc", "platelets", "plasma"]

GROUPS: tuple[str, ...] = ("O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+")

# Recipient group -> donor groups whose RED CELLS the recipient may receive.
RED_CELL_DONORS: dict[str, tuple[str, ...]] = {
    "O-": ("O-",),
    "O+": ("O+", "O-"),
    "A-": ("A-", "O-"),
    "A+": ("A+", "A-", "O+", "O-"),
    "B-": ("B-", "O-"),
    "B+": ("B+", "B-", "O+", "O-"),
    "AB-": ("AB-", "A-", "B-", "O-"),
    "AB+": GROUPS,
}

# Recipient ABO -> donor ABO whose PLASMA is compatible (Rh does not matter for plasma).
_PLASMA_ABO: dict[str, tuple[str, ...]] = {
    "O": ("O", "A", "B", "AB"),
    "A": ("A", "AB"),
    "B": ("B", "AB"),
    "AB": ("AB",),
}


def _abo(group: str) -> str:
    return group.rstrip("+-")


def compatible_donor_groups(recipient: str, component: Component) -> tuple[str, ...]:
    """Donor groups acceptable for `recipient`, exact match first.

    Args:
        recipient: patient's blood group, e.g. "A+".
        component: "whole", "rbc", "platelets" or "plasma".
    """
    if component == "plasma":
        allowed = _PLASMA_ABO[_abo(recipient)]
        groups = tuple(g for g in GROUPS if _abo(g) in allowed)
    else:
        groups = RED_CELL_DONORS[recipient]
    return (recipient, *(g for g in groups if g != recipient)) if recipient in groups else groups


def donor_groups_for_shortage(short_group: str) -> tuple[str, ...]:
    """Donors to contact when `short_group` stock is low: exact group first, then compatible ones."""
    return compatible_donor_groups(short_group, "rbc")


def red_cell_table() -> dict[str, object]:
    """The red-cell rule as a public table (home page "who can you give to?" widget).

    Returns:
        {"groups": [...], "receive_from": {group: [...]}, "give_to": {group: [...]}},
        where give_to is derived from RED_CELL_DONORS, so both views come from one rule.
    """
    give_to = {donor: [r for r in GROUPS if donor in RED_CELL_DONORS[r]] for donor in GROUPS}
    return {
        "groups": list(GROUPS),
        "receive_from": {r: list(RED_CELL_DONORS[r]) for r in GROUPS},
        "give_to": give_to,
    }
