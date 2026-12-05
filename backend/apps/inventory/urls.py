"""URL routes of the inventory app, mounted under /api/."""
from django.urls import path

from .views import BloodNeedsView

urlpatterns = [path("stock/needs/", BloodNeedsView.as_view(), name="stock-needs")]
