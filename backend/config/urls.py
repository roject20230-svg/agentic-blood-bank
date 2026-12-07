"""Root URL map: Django admin, every app's API under /api/, and the OpenAPI docs."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.accounts.urls")),  # auth/login, auth/refresh, auth/logout, me
    path("api/", include("apps.core.urls")),  # health, jobs/run-daily, stats/public
    path("api/", include("apps.donors.urls")),  # donors/register, eligibility/check
    path("api/", include("apps.places.urls")),  # places, mobile-units/verify, van-reports
    path("api/", include("apps.blood_requests.urls")),  # hospitals, urgent-requests
    path("api/", include("apps.inventory.urls")),  # stock/needs, stock/summary, units
    path("api/", include("apps.notifications.urls")),  # notifications, outreach
    path("api/", include("apps.ai_agents.urls")),  # jobs/agent-*, agents/runs, assistant
    # API docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
