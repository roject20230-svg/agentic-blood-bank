"""URL routes of the AI agents app, mounted under /api/."""

from django.urls import path

from . import demo_views, views

urlpatterns = [
    path("jobs/agent-context/", views.AgentContextView.as_view(), name="jobs-agent-context"),
    path("jobs/agent-run/", views.AgentRunUploadView.as_view(), name="jobs-agent-run"),
    path("jobs/agents/", views.ScheduledAgentsView.as_view(), name="jobs-agents-hourly"),
    path("agents/wake/", views.WakeAgentsView.as_view(), name="agents-wake"),
    path("agents/runs/", views.AgentRunListView.as_view(), name="agent-runs"),
    path("agents/run/", views.AgentRunNowView.as_view(), name="agent-run-now"),
    path("agents/autonomy/", views.AutonomyView.as_view(), name="agent-autonomy"),
    path("admin/demo-show/", demo_views.DemoShowView.as_view(), name="demo-show"),
    path("admin/demo-show/whatsapp/", demo_views.DemoShowWhatsAppView.as_view(), name="demo-show-whatsapp"),
    path("assistant/", views.AssistantView.as_view(), name="assistant"),
    path("assistant/feedback/", views.AssistantFeedbackView.as_view(), name="assistant-feedback"),
]
