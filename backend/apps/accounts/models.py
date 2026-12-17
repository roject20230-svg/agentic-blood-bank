"""The user account and its role (FR-01, FR-02).

Why it exists: one account per person; the `role` decides which dashboard
they see and which API views they may call (see permissions.py).
"""

from __future__ import annotations

from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """A person who can log in: admin, staff, lab technician, hospital requester or donor."""

    class Role(models.TextChoices):
        """The five roles from Chapter 2. Order matches the use-case diagram."""

        ADMIN = "admin", "Admin"
        STAFF = "staff", "Blood bank staff"
        LAB = "lab", "Lab technician"
        REQUESTER = "requester", "Hospital requester"
        DONOR = "donor", "Donor"

    class Language(models.TextChoices):
        """Interface languages. Arabic is the default for our users."""

        ENGLISH = "en", "English"
        ARABIC = "ar", "العربية"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.DONOR)
    phone = models.CharField(max_length=20, blank=True)
    preferred_language = models.CharField(max_length=2, choices=Language.choices, default=Language.ARABIC)

    # Two-step login (FR-01b): team accounts also type a code from an authenticator app.
    #: The TOTP secret, encrypted (apps.core.crypto). Empty until the first login sets it up.
    mfa_secret = models.TextField(blank=True)
    #: True once the person typed a first valid code (the app is set up).
    mfa_enabled = models.BooleanField(default=False)
    #: Last time step used: a code is never accepted twice.
    mfa_last_step = models.BigIntegerField(default=0)
    #: The team's shared test logins (donor, staff, lab, hospital, admin) for the graduation
    #: demo. They skip the two-step login; every real account goes through it.
    is_demo_account = models.BooleanField(default=False)
    #: Account lockout (NFR security): wrong passwords in a row, and the lock end time.
    #: Stored in the database (not the cache) so it holds across serverless instances.
    failed_logins = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)

    def __str__(self) -> str:
        return f"{self.get_full_name() or self.username} ({self.role})"

    def has_role(self, *roles: str) -> bool:
        """Return True if this user has any of `roles` (superusers always do).

        Args:
            roles: role values such as `User.Role.STAFF`.
        """
        return self.is_superuser or self.role in roles
