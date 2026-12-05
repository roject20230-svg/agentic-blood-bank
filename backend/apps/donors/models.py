"""Donor models are built in Sprint 1 (BE-03): Donor, consent, channels, eligibility.

Rules already decided (Chapter 2):
- one donor per national ID (FR-07) — store it encrypted, never show it in lists;
- channels: WhatsApp / e-mail, with consent on/off (FR-10, FR-11);
- next eligible date is calculated from the last donation.
"""
