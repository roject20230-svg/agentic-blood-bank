"""`python manage.py seed`: fill the database with realistic SYNTHETIC data.

Why it exists: every teammate (and the demo server) needs the same believable
data: the centre, 10 official vans with this week's visits, 6 hospitals, ~250
donors with donation history, blood units (stock computed from them), open
hospital requests, a fresh urgent request, an outreach draft and staff notifications.

Safe to run again: rows are updated, not duplicated. Visits are generated
relative to today, so the website always shows "this week". All people,
national IDs and phone numbers are generated; none are real.
Demo login accounts are created only when DEBUG is on (or with --demo-users).
"""

from __future__ import annotations

import importlib.util
import json
import random
from datetime import date, time, timedelta
from decimal import Decimal
from importlib import import_module
from typing import Any

from django.conf import settings
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.ai_agents.forecasting import ForecastService
from apps.ai_agents.models import DailyDemand
from apps.blood_requests.models import (
    Hospital,
    HospitalRequest,
    HospitalStaffProfile,
    UrgentRequest,
    UrgentRequestEvent,
)
from apps.blood_requests.processing import RequestProcessingService
from apps.core import crypto
from apps.core.jobs import propose_shortage_outreach
from apps.core.models import CentreSettings
from apps.core.reference import BloodGroup
from apps.donors.models import ConsentRecord, Donation, Donor
from apps.inventory.lab import LabService, ScreeningInput
from apps.inventory.models import SHELF_LIFE_DAYS, BloodUnit, ScreeningResult
from apps.inventory.services import InventoryService
from apps.notifications.models import OutboundMessage, OutreachCampaign
from apps.notifications.sending import MessageSender
from apps.notifications.services import OutreachService
from apps.places import egypt
from apps.places.models import Centre, CentreStock, MobileUnit, UnitVisit

DEMO_PASSWORD = "123456"  # noqa: S105 - public demo password chosen by the team (see accounts 0002)
DEMO_REQUEST_SUFFIX = "00042"

CENTRE = {
    "name_en": "Main Blood Bank Centre",
    "name_ar": "المركز الرئيسي لبنك الدم",
    "address_en": "Makram Ebeid St, Nasr City, Cairo",
    "address_ar": "شارع مكرم عبيد، مدينة نصر، القاهرة",
    "governorate": "cairo",
    "latitude": Decimal("30.056100"),
    "longitude": Decimal("31.340100"),
    "opens": time(9),
    "closes": time(21),
}

# code, plate, team leader (en, ar)
VANS = [
    ("BB-MU-001", "د م ج 1001", "Dr. Laila Hany", "د. ليلى هاني"),
    ("BB-MU-003", "ع و ن 3003", "Dr. Mahmoud Reda", "د. محمود رضا"),
    ("BB-MU-007", "ب ن ق 4521", "Dr. Mona Adel", "د. منى عادل"),
    ("BB-MU-009", "س ع د 7310", "Dr. Ahmed Samir", "د. أحمد سمير"),
    ("BB-MU-014", "ق ل م 1184", "Dr. Heba Mostafa", "د. هبة مصطفى"),
    ("BB-MU-018", "ط ر ي 6602", "Dr. Youssef Ali", "د. يوسف علي"),
    ("BB-MU-021", "م ص ر 3947", "Dr. Dina Kamal", "د. دينا كمال"),
    ("BB-MU-027", "س ي ن 2026", "Dr. Tarek Fouad", "د. طارق فؤاد"),
    ("BB-MU-033", "ن ي ل 5150", "Dr. Rania Saad", "د. رانيا سعد"),
    ("BB-MU-042", "ب ح ر 8820", "Dr. Khaled Morsy", "د. خالد مرسي"),
]

# code, day offset, opens, closes, (name en, name ar), (address en, address ar), governorate, lat, lng
VISITS = [
    (
        "BB-MU-014",
        0,
        10,
        16,
        ("Cairo University, main gate", "جامعة القاهرة، البوابة الرئيسية"),
        ("University St, Giza", "شارع الجامعة، الجيزة"),
        "giza",
        "30.026200",
        "31.208100",
    ),
    (
        "BB-MU-021",
        0,
        12,
        20,
        ("City Stars mall, gate 3", "سيتي ستارز، البوابة 3"),
        ("Omar Ibn El Khattab St, Nasr City, Cairo", "شارع عمر بن الخطاب، مدينة نصر، القاهرة"),
        "cairo",
        "30.072600",
        "31.346000",
    ),
    (
        "BB-MU-007",
        1,
        9,
        15,
        ("Ain Shams University", "جامعة عين شمس"),
        ("El Khalifa El Maamoun St, Abbassia, Cairo", "شارع الخليفة المأمون، العباسية، القاهرة"),
        "cairo",
        "30.076600",
        "31.284500",
    ),
    (
        "BB-MU-033",
        2,
        16,
        21,
        ("Maadi Sporting Club", "نادي المعادي الرياضي"),
        ("Road 15, Maadi, Cairo", "شارع 15، المعادي، القاهرة"),
        "cairo",
        "29.959000",
        "31.258500",
    ),
    (
        "BB-MU-018",
        3,
        13,
        19,
        ("Arkan Plaza, Sheikh Zayed", "أركان بلازا، الشيخ زايد"),
        ("26th of July Corridor, Sheikh Zayed, Giza", "محور 26 يوليو، الشيخ زايد، الجيزة"),
        "giza",
        "30.027000",
        "30.993000",
    ),
    (
        "BB-MU-042",
        4,
        10,
        16,
        ("Alexandria University", "جامعة الإسكندرية"),
        ("El Shatby, Alexandria", "الشاطبي، الإسكندرية"),
        "alexandria",
        "31.209600",
        "29.909300",
    ),
    (
        "BB-MU-009",
        5,
        10,
        15,
        ("Suez Canal University", "جامعة قناة السويس"),
        ("Ring Road, Ismailia", "الطريق الدائري، الإسماعيلية"),
        "ismailia",
        "30.619800",
        "32.271700",
    ),
    (
        "BB-MU-027",
        6,
        9,
        14,
        ("Sinai University, Arish campus", "جامعة سيناء، فرع العريش"),
        ("El Masaeed, Arish, North Sinai", "المساعيد، العريش، شمال سيناء"),
        "north-sinai",
        "31.131000",
        "33.798000",
    ),
]

#: (slug, name EN, name AR, official phone). The phones are DEMO numbers (not the hospitals' real
#: lines): in a real deployment the admin enters each hospital's official switchboard number,
#: which is the number called to verify team access requests (FR-02b).
HOSPITALS = [
    ("kasr-alainy", "Kasr Al Ainy University Hospital", "مستشفى قصر العيني الجامعي", "0200000101"),
    ("ain-shams", "Ain Shams University Hospital", "مستشفى عين شمس الجامعي", "0200000102"),
    ("nasser-institute", "Nasser Institute Hospital", "مستشفى معهد ناصر", "0200000103"),
    ("el-sahel", "El Sahel Teaching Hospital", "مستشفى الساحل التعليمي", "0200000104"),
    ("national-cancer", "National Cancer Institute", "المعهد القومي للأورام", "0200000105"),
    ("arish-general", "El Arish General Hospital", "مستشفى العريش العام", "0200000106"),
]

#: FR-47: hospital locations, shared with the blood_requests 0005 data migration.
HOSPITAL_LOCATIONS = import_module("apps.blood_requests.migrations.0005_location").DEMO_LOCATIONS

# Available units per group (O- critical, B-/A-/AB- low, the rest fine); split across components below.
# Chosen so the AI agents have real decisions (ai/agents): A+ looks "fine" by threshold (45 ≥ 25) but
# hospitals use ~12 a day, so it lasts under 4 days; AB- looks "low" (21) but lasts ~50 days, and
# 6 of its units expire within a week (more than will be used).
STOCK = {"O-": 6, "B-": 14, "A-": 18, "AB-": 21, "O+": 88, "A+": 45, "B+": 47, "AB+": 31}
#: Units per group made to expire within 4-6 days (Inventory watch agent: waste warning).
EXPIRING_SOON = {"AB-": 6}
COMPONENT_SHARE = (("rbc", 0.6), ("whole", 0.2), ("plasma", 0.15), ("platelets", 0.05))

DEMO_USERS = [
    ("donor", "Omar", "Hassan", User.Role.DONOR),
    ("staff", "Ahmed", "Fathy", User.Role.STAFF),
    ("lab", "Karim", "Nabil", User.Role.LAB),
    ("hospital", "Nour", "Adel", User.Role.REQUESTER),
    ("admin", "Admin", "", User.Role.ADMIN),
]

FIRST_NAMES_M = ["Ahmed", "Mohamed", "Mahmoud", "Omar", "Youssef", "Karim", "Mostafa", "Hassan", "Tarek", "Amr", "Ali"]
FIRST_NAMES_F = ["Mariam", "Nour", "Salma", "Aya", "Hana", "Mona", "Dina", "Rania", "Laila", "Yasmin", "Farida"]
LAST_NAMES = ["Hassan", "Ibrahim", "Mahmoud", "Saeed", "Fathy", "Nabil", "Adel", "Kamal", "Mostafa", "Samir", "Fouad"]
# Roughly Egypt's ABO/Rh distribution.
GROUP_WEIGHTS = {"O+": 32, "A+": 30, "B+": 17, "AB+": 6, "O-": 4, "A-": 5, "B-": 4, "AB-": 2}
GOVERNORATE_WEIGHTS = {"cairo": 40, "giza": 25, "alexandria": 12, "ismailia": 8, "north-sinai": 5, "qalyubia": 10}


def synthetic_national_id(rng: random.Random, birth: date, female: bool) -> str:
    """A well-formed but fake ID: century digit, YYMMDD, governorate code, serial (odd = male)."""
    century = "2" if birth.year < 2000 else "3"
    serial = rng.randrange(0, 999) * 10 + (rng.choice([0, 2, 4, 6, 8]) if female else rng.choice([1, 3, 5, 7, 9]))
    return f"{century}{birth:%y%m%d}{rng.randrange(1, 35):02d}{serial:04d}{rng.randrange(10)}"


class Command(BaseCommand):
    help = "Create or refresh synthetic demo data (idempotent)."

    def add_arguments(self, parser: Any) -> None:
        parser.add_argument("--donors", type=int, default=250, help="How many synthetic donors to ensure.")
        parser.add_argument("--demo-users", action="store_true", help="Create demo logins even when DEBUG is off.")
        parser.add_argument(
            "--passwords-file",
            help="JSON file {username: password} kept outside the repo. Sets strong demo passwords (production demo).",
        )

    @transaction.atomic
    def handle(self, *args: Any, **options: Any) -> None:
        today = timezone.localdate()
        rng = random.Random(2026)  # noqa: S311 - fixed seed for repeatable FAKE data, not security
        self._places(today)
        self._hospitals_and_demo_request(today)
        if settings.DEBUG or options["demo_users"]:
            self._demo_users(options.get("passwords_file"))
        created = self._donors(rng, today, options["donors"])
        if not BloodUnit.objects.exists():  # stock and the work queue are created once
            self._stock(rng, today)
            self._work_queue(today)
            propose_shortage_outreach()
        if settings.DEBUG or options["demo_users"]:
            # Demo data for each role's dashboard (idempotent, safe on an already-seeded database).
            self._hospital_demo(today)
            self._donor_demo(today)
            self._lab_demo(today)
            self._admin_demo(rng, today)
            self._agents_demo()
        self.stdout.write(self.style.SUCCESS(f"Seed done. New synthetic donors: {created}."))

    def _places(self, today: date) -> None:
        # This project's own centre is synthetic: it carries the demo badge like the vans.
        Centre.objects.update_or_create(
            name_en=CENTRE["name_en"], defaults={**CENTRE, "type": "main_centre", "is_demo": True}
        )
        units = {}
        for code, plate, leader_en, leader_ar in VANS:
            units[code], _ = MobileUnit.objects.update_or_create(
                code=code,
                defaults={
                    "plate": plate,
                    "team_leader_en": leader_en,
                    "team_leader_ar": leader_ar,
                    "registration_valid_until": today + timedelta(days=365),
                    "is_active": True,
                    "is_demo": True,
                },
            )
        for code, offset, opens, closes, name, address, gov, lat, lng in VISITS:
            UnitVisit.objects.update_or_create(
                unit=units[code],
                date=today + timedelta(days=offset),
                defaults={
                    "opens": time(opens),
                    "closes": time(closes),
                    "name_en": name[0],
                    "name_ar": name[1],
                    "address_en": address[0],
                    "address_ar": address[1],
                    "governorate": gov,
                    "latitude": Decimal(lat),
                    "longitude": Decimal(lng),
                },
            )
        # Real centres of all 27 governorates + clearly marked demo vans and stock (S-06).
        egypt.load_real_centres(Centre)
        egypt.ensure_demo_vans(MobileUnit, UnitVisit, today)
        egypt.ensure_demo_stock(Centre, CentreStock)

    def _hospitals_and_demo_request(self, today: date) -> None:
        for slug, name_en, name_ar, phone in HOSPITALS:
            gov, addr_en, addr_ar, lat, lng = HOSPITAL_LOCATIONS[slug]
            Hospital.objects.update_or_create(
                slug=slug,
                defaults={
                    "name_en": name_en, "name_ar": name_ar, "phone": phone, "governorate": gov,
                    "address_en": addr_en, "address_ar": addr_ar, "latitude": lat, "longitude": lng,
                },
            )
        code = f"UR-{today.year}-{DEMO_REQUEST_SUFFIX}"
        request, created = UrgentRequest.objects.get_or_create(
            code=code,
            defaults={
                "hospital": Hospital.objects.get(slug="kasr-alainy"),
                "ward": "ICU",
                "blood_group": BloodGroup.O_NEG,
                "component": UrgentRequest.Component.RBC,
                "units": 4,
                "urgency": UrgentRequest.Urgency.CRITICAL,
                "needed_by": timezone.now() + timedelta(hours=5),
                "patient_ref": "KA-2291",
                "contact_name": "Dr. Demo",
                "contact_phone": "01000000000",
                "doctor_confirmed": True,
                "stage": UrgentRequest.Stage.MATCHING,
                "units_ready": 2,
            },
        )
        if created:
            for stage in (UrgentRequest.Stage.RECEIVED, UrgentRequest.Stage.VERIFIED, UrgentRequest.Stage.MATCHING):
                UrgentRequestEvent.objects.create(request=request, stage=stage)

    def _demo_users(self, passwords_file: str | None = None) -> None:
        # Production demo: strong random passwords come from a private local file and are never printed.
        passwords: dict[str, str] = {}
        if passwords_file:
            with open(passwords_file, encoding="utf-8") as fh:
                passwords = json.load(fh)
        for username, first, last, role in DEMO_USERS:
            user, created = User.objects.get_or_create(
                username=username,
                defaults={
                    "first_name": first,
                    "last_name": last,
                    "role": role,
                    "email": f"{username}@example.com",
                    # The team's shared test logins: they skip the two-step login (FR-01b).
                    "is_demo_account": True,
                },
            )
            if created or username in passwords:
                user.set_password(passwords.get(username, DEMO_PASSWORD))
                user.is_staff = user.is_superuser = role == User.Role.ADMIN
                user.save()
        HospitalStaffProfile.objects.get_or_create(
            user=User.objects.get(username="hospital"), defaults={"hospital": Hospital.objects.get(slug="kasr-alainy")}
        )
        names = ", ".join(u[0] for u in DEMO_USERS)
        if passwords:
            self.stdout.write(f"Demo logins: {names} (passwords from {passwords_file})")
        else:
            self.stdout.write(f"Demo logins: {names} / {DEMO_PASSWORD}")

    def _hospital_demo(self, today: date) -> None:
        """S-20…S-23: the demo hospital user sees requests in every state and one urgent request to confirm."""
        user = User.objects.filter(username="hospital").first()
        if user is None:
            return
        kasr = Hospital.objects.get(slug="kasr-alainy")
        service = RequestProcessingService(actor=user)
        now = timezone.now()

        def ensure(ref: str, group: str, units: int, urgency: str, hours: int) -> HospitalRequest:
            existing = HospitalRequest.objects.filter(hospital=kasr, patient_ref=ref).first()
            return existing or service.create(
                hospital=kasr,
                blood_group=group,
                component="rbc",
                units=units,
                urgency=urgency,
                needed_by=now + timedelta(hours=hours),
                patient_ref=ref,
            )

        issued = ensure("KA-0907", "O+", 1, "planned", 48)
        if issued.status == HospitalRequest.Status.PENDING:
            unit = BloodUnit.objects.filter(status="available", blood_group="O+", component="rbc").first()
            if unit:
                staff = User.objects.filter(username="staff").first()
                RequestProcessingService(actor=staff).reserve(issued, unit_ids=[unit.pk])
                RequestProcessingService(actor=staff).issue(issued)
        cancelled = ensure("KA-0815", "B+", 1, "planned", 72)
        if cancelled.status == HospitalRequest.Status.PENDING:
            service.cancel(cancelled)
        ensure("KA-1302", "AB+", 1, "critical", 5)
        urgent, created = UrgentRequest.objects.get_or_create(
            code=f"UR-{today.year}-00088",
            defaults={
                "hospital": kasr,
                "ward": "Surgery",
                "blood_group": BloodGroup.B_NEG,
                "component": UrgentRequest.Component.RBC,
                "units": 2,
                "urgency": UrgentRequest.Urgency.URGENT,
                "needed_by": now + timedelta(hours=20),
                "patient_ref": "KA-3310",
                "contact_name": "Dr. Hany Saleh",
                "contact_phone": "01000000001",
                "doctor_confirmed": True,
            },
        )
        if created:
            UrgentRequestEvent.objects.create(request=urgent, stage=UrgentRequest.Stage.RECEIVED)

    def _admin_demo(self, rng: random.Random, today: date) -> None:
        """S-50…S-56: demand history + forecasts, pending sign-ups, past discards, a logged outreach."""
        admin = User.objects.filter(username="admin").first()
        if admin is None:
            return
        # S-54: demo centre contact, so public pages that show it are never blank (only fills empty fields).
        centre = CentreSettings.load()
        if not centre.contact_phone or not centre.contact_email:
            centre.contact_phone = centre.contact_phone or "0200000100"
            centre.contact_email = centre.contact_email or "centre@example.com"
            centre.save(update_fields=["contact_phone", "contact_email"])
        # S-51: two years of synthetic daily demand (ai/data/synthetic_demand.py), then the baseline forecast.
        if not DailyDemand.objects.exists():
            generator = settings.BASE_DIR.parent / "ai" / "data" / "synthetic_demand.py"
            if generator.exists():
                spec = importlib.util.spec_from_file_location("synthetic_demand", generator)
                module = importlib.util.module_from_spec(spec)  # type: ignore[arg-type]
                spec.loader.exec_module(module)  # type: ignore[union-attr]
                series = module.daily_demand(end=today - timedelta(days=1))
                DailyDemand.objects.bulk_create(
                    DailyDemand(day=day, blood_group=group, units=units, source=DailyDemand.Source.SYNTHETIC)
                    for group, points in series.items()
                    for day, units in points
                )
        ForecastService().baseline(today)

        # S-53: three online sign-ups waiting for an ID check.
        for i in range(3):
            code = f"D-{59000 + i}"
            if Donor.objects.filter(donor_code=code).exists():
                continue
            birth = date(1995 + i, 3 + i, 10 + i)
            national_id = synthetic_national_id(rng, birth, i == 1)
            first, last = [("Youssef", "Adel"), ("Salma", "Fawzy"), ("Mostafa", "Kamal")][i]
            user = User.objects.create(
                username=f"signup{i + 1}", first_name=first, last_name=last, role=User.Role.DONOR
            )
            user.set_unusable_password()
            user.save(update_fields=["password"])
            Donor.objects.create(
                user=user,
                donor_code=code,
                national_id_encrypted=crypto.encrypt(national_id),
                national_id_hash=crypto.lookup_hash(national_id),
                national_id_last4=national_id[-4:],
                birth_date=birth,
                sex=Donor.Sex.FEMALE if i == 1 else Donor.Sex.MALE,
                governorate=["cairo", "giza", "alexandria"][i],
                blood_group=["A+", "O+", ""][i],
                consent_messages=True,
                consent_updated_at=timezone.now(),
            )

        # S-52: some discarded and expired units in past months (the report is never empty).
        if not BloodUnit.objects.filter(status=BloodUnit.Status.EXPIRED).exists():
            for months_back in range(1, 7):
                for j in range(2 + months_back % 3):
                    collected = today - timedelta(days=30 * months_back + 40 + j)
                    status = BloodUnit.Status.EXPIRED if j % 2 == 0 else BloodUnit.Status.DISCARDED
                    unit = BloodUnit.objects.create(
                        unit_number=f"U-{collected.year}-9{months_back:02d}{j:03d}",
                        blood_group=rng.choice(list(STOCK)),
                        component="platelets" if status == BloodUnit.Status.EXPIRED else "whole",
                        collected_on=collected,
                        expires_on=collected + timedelta(days=5 if status == BloodUnit.Status.EXPIRED else 35),
                        status=status,
                        discard_reason="Bag damaged (synthetic demo)" if status == BloodUnit.Status.DISCARDED else "",
                    )
                    changed = timezone.now() - timedelta(days=30 * months_back)
                    BloodUnit.objects.filter(pk=unit.pk).update(updated_at=changed)

        # S-56: approve one shortage outreach so the message log shows logged (never sent) messages.
        if not OutboundMessage.objects.exists():
            draft = OutreachCampaign.objects.filter(
                kind=OutreachCampaign.Kind.SHORTAGE, status=OutreachCampaign.Status.DRAFT
            ).first()
            if draft is not None and draft.recipients.exists():
                OutreachService(actor=admin).approve(draft)
                MessageSender().run()

    def _agents_demo(self) -> None:
        """S-57: one run of the daily AI agents, so the decision log and briefing are not empty."""
        from apps.ai_agents.models import AgentRun

        if AgentRun.objects.exists():
            return
        try:
            call_command("run_agents", "--no-llm", stdout=self.stdout)
        except CommandError as error:  # the ai/ folder is not deployed with the API
            self.stdout.write(f"Agents skipped: {error}")

    #: Units the lab queue (S-40) always shows after a seed.
    LAB_QUEUE_MIN = 6

    def _lab_demo(self, today: date) -> None:
        """S-40/S-41: keep a few units waiting for screening, and some past results.

        Safe to run again: it only tops the queue up, from synthetic donors who
        have not donated for 90 days, and adds past results only once.
        """
        lab = User.objects.filter(username="lab").first()
        if lab is None:
            return
        waiting = BloodUnit.objects.filter(status=BloodUnit.Status.QUARANTINE, screening__isnull=True).count()
        missing = self.LAB_QUEUE_MIN + (0 if ScreeningResult.objects.exists() else 3) - waiting
        if missing > 0:
            recent = Donation.objects.filter(donated_on__gt=today - timedelta(days=90)).values("donor_id")
            donors = (
                Donor.objects.exclude(blood_group="")
                .exclude(pk__in=recent)
                .exclude(user__username="donor")
                .order_by("donor_code")[:missing]
            )
            inventory = InventoryService(actor=None)
            for i, donor in enumerate(donors):
                donation = Donation.objects.create(
                    donor=donor, donated_on=today - timedelta(days=i % 2), place_label=CENTRE["name_en"]
                )
                inventory.create_for_donation(donation, blood_group=donor.blood_group)
        if not ScreeningResult.objects.exists():
            queue = list(BloodUnit.objects.filter(status=BloodUnit.Status.QUARANTINE, screening__isnull=True)[:3])
            negative = dict.fromkeys(ScreeningResult.MARKERS, ScreeningResult.Marker.NEGATIVE)
            service = LabService(actor=lab)
            for i, unit in enumerate(queue):
                markers = {**negative, "syphilis": "reactive"} if i == 2 else negative
                service.record(
                    unit,
                    ScreeningInput(
                        **markers,
                        confirmed_group=unit.blood_group,
                        decision="discard" if i == 2 else "pass",
                        discard_reason="Syphilis reactive (synthetic demo)" if i == 2 else "",
                    ),
                )

    def _donor_demo(self, today: date) -> None:
        """S-10…S-12: the demo `donor` login gets a donor profile with three past donations."""
        user = User.objects.filter(username="donor").first()
        if user is None or hasattr(user, "donor_profile"):
            return
        rng = random.Random(4242)  # noqa: S311 - fixed seed for FAKE data
        birth = date(1996, 4, 12)
        national_id = synthetic_national_id(rng, birth, False)
        donor = Donor.objects.create(
            user=user,
            donor_code="D-49999",
            national_id_encrypted=crypto.encrypt(national_id),
            national_id_hash=crypto.lookup_hash(national_id),
            national_id_last4=national_id[-4:],
            birth_date=birth,
            sex=Donor.Sex.MALE,
            governorate="cairo",
            blood_group=BloodGroup.O_NEG,
            channel=Donor.Channel.WHATSAPP,
            notify_whatsapp=True,
            notify_email=False,
            consent_messages=True,
            consent_updated_at=timezone.now(),
            verified_at=timezone.now(),
        )
        ConsentRecord.objects.create(
            donor=donor, consent_messages=True, notify_whatsapp=True, notify_email=False, source="signup"
        )
        for days_ago, place in ((40, CENTRE["name_en"]), (170, VISITS[0][4][0]), (300, CENTRE["name_en"])):
            Donation.objects.create(donor=donor, donated_on=today - timedelta(days=days_ago), place_label=place)

    def _donors(self, rng: random.Random, today: date, target: int) -> int:
        existing = Donor.objects.count()
        groups, group_w = zip(*GROUP_WEIGHTS.items(), strict=True)
        govs, gov_w = zip(*GOVERNORATE_WEIGHTS.items(), strict=True)
        created = 0
        for index in range(existing, target):
            female = rng.random() < 0.45
            first = rng.choice(FIRST_NAMES_F if female else FIRST_NAMES_M)
            last = rng.choice(LAST_NAMES)
            birth = today - timedelta(days=rng.randrange(19 * 365, 58 * 365))
            national_id = synthetic_national_id(rng, birth, female)
            id_hash = crypto.lookup_hash(national_id)
            if Donor.objects.filter(national_id_hash=id_hash).exists():
                continue
            channel = Donor.Channel.WHATSAPP if rng.random() < 0.8 else Donor.Channel.EMAIL
            user = User.objects.create(
                username=f"donor{index:04d}",
                first_name=first,
                last_name=last,
                role=User.Role.DONOR,
                phone=f"010{rng.randrange(10**7, 10**8)}",
            )
            user.set_unusable_password()  # synthetic donors cannot log in
            user.save(update_fields=["password"])
            donor = Donor.objects.create(
                user=user,
                donor_code=f"D-{50000 + index}",
                national_id_encrypted=crypto.encrypt(national_id),
                national_id_hash=id_hash,
                national_id_last4=national_id[-4:],
                birth_date=birth,
                sex=Donor.Sex.FEMALE if female else Donor.Sex.MALE,
                governorate=rng.choices(govs, gov_w)[0],
                blood_group=rng.choices(groups, group_w)[0],
                channel=channel,
                notify_whatsapp=channel == Donor.Channel.WHATSAPP,
                notify_email=channel == Donor.Channel.EMAIL,
                consent_messages=True,
                consent_updated_at=timezone.now(),
                verified_at=timezone.now(),
            )
            # 0-4 past donations, at least 90 days apart.
            day = today - timedelta(days=rng.randrange(0, 120))
            for _ in range(rng.randrange(0, 5)):
                place = rng.choice([CENTRE["name_en"], *[visit[4][0] for visit in VISITS]])
                Donation.objects.create(donor=donor, donated_on=day, place_label=place)
                day -= timedelta(days=rng.randrange(95, 200))
            created += 1
        return created

    def _stock(self, rng: random.Random, today: date) -> None:
        """Available units per STOCK (some expiring within 3 days) + quarantine units for recent donations."""
        serial = 0

        def unit(group: str, component: str, collected: date, status: str, donation: Donation | None = None) -> None:
            nonlocal serial
            serial += 1
            BloodUnit.objects.create(
                unit_number=f"U-{collected.year}-{serial:06d}",
                donation=donation,
                blood_group=group,
                component=component,
                collected_on=collected,
                expires_on=collected + timedelta(days=SHELF_LIFE_DAYS[component]),
                status=status,
            )

        for group, total in STOCK.items():
            for component, share in COMPONENT_SHARE:
                count = max(1, round(total * share)) if total >= 10 else (total if component == "rbc" else 0)
                for _ in range(count):
                    life = SHELF_LIFE_DAYS[component]
                    # Mostly fresh, a few close to expiry so the "expiring" list is not empty.
                    age = life - rng.randrange(1, 3) if rng.random() < 0.06 else rng.randrange(0, max(1, life // 2))
                    unit(group, component, today - timedelta(days=age), BloodUnit.Status.AVAILABLE)
        for group, count in EXPIRING_SOON.items():
            ids = list(
                BloodUnit.objects.filter(blood_group=group, status=BloodUnit.Status.AVAILABLE, component="rbc")
                .order_by("pk")
                .values_list("pk", flat=True)[:count]
            )
            for offset, pk in enumerate(ids):
                BloodUnit.objects.filter(pk=pk).update(expires_on=today + timedelta(days=4 + offset % 3))
        # Donations of the last 2 days are still waiting for screening (lab, S-40).
        for donation in Donation.objects.filter(donated_on__gte=today - timedelta(days=2)).select_related("donor"):
            if donation.donor.blood_group:
                unit(donation.donor.blood_group, "whole", donation.donated_on, BloodUnit.Status.QUARANTINE, donation)

    def _work_queue(self, today: date) -> None:
        """Open hospital requests (one partly reserved) and a fresh public urgent request."""
        now = timezone.now()
        hospitals = {h.slug: h for h in Hospital.objects.all()}
        requester = User.objects.filter(username="hospital").first()
        service = RequestProcessingService(actor=requester)
        plan = [
            ("kasr-alainy", "A+", "rbc", 2, "urgent", 6, "KA-1180"),
            ("ain-shams", "O+", "rbc", 3, "planned", 30, "AS-2207"),
            ("nasser-institute", "B+", "platelets", 1, "critical", 3, "NI-0451"),
            ("el-sahel", "AB+", "plasma", 2, "planned", 48, "ES-3321"),
            ("national-cancer", "A-", "rbc", 2, "urgent", 20, "NC-7710"),
        ]
        for slug, group, component, units, urgency, hours, ref in plan:
            service.create(
                hospital=hospitals[slug],
                blood_group=group,
                component=component,
                units=units,
                urgency=urgency,
                needed_by=now + timedelta(hours=hours),
                patient_ref=ref,
            )
        # One request already partly reserved, so the processing screen shows both states.
        partly = HospitalRequest.objects.get(patient_ref="AS-2207")
        first = (
            BloodUnit.objects.filter(status="available", blood_group="O+", component="rbc")
            .order_by("expires_on")
            .first()
        )
        if first:
            RequestProcessingService().reserve(partly, unit_ids=[first.pk])
        fresh = UrgentRequest.objects.create(
            code=f"UR-{today.year}-00077",
            hospital=hospitals["el-sahel"],
            ward="Emergency",
            blood_group="O-",
            component="rbc",
            units=3,
            urgency="critical",
            needed_by=now + timedelta(hours=4),
            patient_ref="ES-9902",
            contact_name="Dr. Sameh Lotfy",
            contact_phone="01001234567",
            doctor_confirmed=True,
        )
        UrgentRequestEvent.objects.create(request=fresh, stage=UrgentRequest.Stage.RECEIVED)
