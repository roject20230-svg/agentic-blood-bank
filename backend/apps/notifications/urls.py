"""URL routes of the notifications app, mounted under /api/."""
from django.urls import path

from .views import (
    CampaignApproveView,
    CampaignDetailView,
    CampaignListView,
    CampaignRejectView,
    MarkReadView,
    NotificationListView,
    UnreadCountView,
)

urlpatterns = [
    path("notifications/", NotificationListView.as_view(), name="notifications"),
    path("notifications/unread-count/", UnreadCountView.as_view(), name="notifications-unread"),
    path("notifications/read/", MarkReadView.as_view(), name="notifications-read"),
    path("outreach/", CampaignListView.as_view(), name="outreach"),
    path("outreach/<int:pk>/", CampaignDetailView.as_view(), name="outreach-detail"),
    path("outreach/<int:pk>/approve/", CampaignApproveView.as_view(), name="outreach-approve"),
    path("outreach/<int:pk>/reject/", CampaignRejectView.as_view(), name="outreach-reject"),
]
