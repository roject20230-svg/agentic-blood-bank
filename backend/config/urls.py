"""Root URL map: Django admin, every app's API under /api/, and the OpenAPI docs."""
from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("apps.accounts.urls")),  # auth/login, auth/refresh, auth/logout, me
    path("api/", include("apps.core.urls")),  # health, jobs/run-daily
    # API docs
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="docs"),
]
