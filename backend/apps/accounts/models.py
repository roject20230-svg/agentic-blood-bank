from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """One account per person. The role decides what they can see and do (FR-02)."""

    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        STAFF = "staff", "Blood bank staff"
        LAB = "lab", "Lab technician"
        REQUESTER = "requester", "Hospital requester"
        DONOR = "donor", "Donor"

    role = models.CharField(max_length=20, choices=Role.choices, default=Role.DONOR)
    phone = models.CharField(max_length=20, blank=True)
    preferred_language = models.CharField(max_length=2, choices=[("en", "English"), ("ar", "العربية")], default="ar")

    def __str__(self) -> str:
        return f"{self.get_full_name() or self.username} ({self.role})"
