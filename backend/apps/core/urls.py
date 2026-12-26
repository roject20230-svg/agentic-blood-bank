"""URL routes of the core app, mounted under /api/."""
from django.urls import path

from apps.notifications.whatsapp_link_views import WhatsAppLinkSyncView, WhatsAppLinkView

from . import access_request_views as access
from . import admin_views as admin
from . import hospital_admin_views as hosp
from .views import CompatibilityView, HealthView, MigrateView, PublicStatsView, RunDailyJobsView, StaffTodayView

urlpatterns = [
    path("health/", HealthView.as_view(), name="health"),
    path("jobs/run-daily/", RunDailyJobsView.as_view(), name="run-daily-jobs"),
    path("jobs/migrate/", MigrateView.as_view(), name="jobs-migrate"),
    path("jobs/demand-history/", admin.DemandHistoryView.as_view(), name="jobs-demand-history"),
    path("jobs/forecasts/", admin.ForecastUploadView.as_view(), name="jobs-forecasts"),
    path("stats/public/", PublicStatsView.as_view(), name="public-stats"),
    path("compatibility/", CompatibilityView.as_view(), name="compatibility"),  # S-01 "who can you give to?" widget
    path("dashboard/staff/", StaffTodayView.as_view(), name="dashboard-staff"),
    # Admin S-50…S-56
    path("dashboard/admin/", admin.AdminKpiView.as_view(), name="dashboard-admin"),
    path("admin/forecasts/", admin.AdminForecastView.as_view(), name="admin-forecasts"),
    path("admin/reports/monthly/", admin.MonthlyReportView.as_view(), name="admin-report-monthly"),
    path("admin/users/", admin.UserListView.as_view(), name="admin-users"),
    path("admin/users/<int:pk>/", admin.UserDetailView.as_view(), name="admin-user"),
    path("admin/donors/pending/", admin.PendingDonorListView.as_view(), name="admin-pending-donors"),
    path("admin/donors/<str:code>/verify/", admin.VerifyDonorView.as_view(), name="admin-verify-donor"),
    path("admin/settings/", admin.SettingsView.as_view(), name="admin-settings"),
    path("admin/vans/", admin.VanListView.as_view(), name="admin-vans"),
    path("admin/vans/<str:code>/", admin.VanDetailView.as_view(), name="admin-van"),
    path("admin/hospitals/", hosp.HospitalListView.as_view(), name="admin-hospitals"),
    path("admin/hospitals/<str:slug>/", hosp.HospitalDetailView.as_view(), name="admin-hospital"),
    path("admin/email/", hosp.EmailStatusView.as_view(), name="admin-email"),
    path("admin/whatsapp/", hosp.WhatsAppView.as_view(), name="admin-whatsapp"),
    path("admin/whatsapp/link/", WhatsAppLinkView.as_view(), name="admin-whatsapp-link"),  # S-63 QR code
    path("whatsapp-link/sync/", WhatsAppLinkSyncView.as_view(), name="whatsapp-link-sync"),
    path("admin/email/test/", hosp.EmailTestView.as_view(), name="admin-email-test"),
    path("admin/audit-log/", admin.AuditLogView.as_view(), name="admin-audit-log"),
    path("admin/messages/", admin.MessageLogView.as_view(), name="admin-messages"),
    # FR-02b team account requests: public form + admin verification queue (S-04d, S-58).
    path("access-requests/", access.AccessRequestCreateView.as_view(), name="access-request-create"),
    path("admin/access-requests/", access.AccessRequestListView.as_view(), name="admin-access-requests"),
    path("admin/access-requests/<str:code>/", access.AccessRequestDetailView.as_view(), name="admin-access-request"),
    path(
        "admin/access-requests/<str:code>/verify/",
        access.AccessRequestVerifyView.as_view(),
        name="admin-access-request-verify",
    ),
    path(
        "admin/access-requests/<str:code>/approve/",
        access.AccessRequestApproveView.as_view(),
        name="admin-access-request-approve",
    ),
    path(
        "admin/access-requests/<str:code>/reject/",
        access.AccessRequestRejectView.as_view(),
        name="admin-access-request-reject",
    ),
]
