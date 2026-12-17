// @vitest-environment jsdom
/** Screen tests for the admin dashboard (S-50 … S-56). */
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { session } from "@/features/auth/session";
import { mockApi, page, renderPage } from "@/test/render";
import type { AdminKpis, AdminSettings, AdminUser, AuditRow, Forecasts, MessageRow, MonthRow, PendingDonor } from "../types";
import { AdminOverviewPage } from "./AdminOverviewPage";
import { AuditLogPage } from "./AuditLogPage";
import { ForecastsPage } from "./ForecastsPage";
import { MessageLogPage } from "./MessageLogPage";
import { ReportsPage } from "./ReportsPage";
import { SettingsPage } from "./SettingsPage";
import { UsersPage } from "./UsersPage";

afterEach(cleanup);

const months: MonthRow[] = [
  { month: "2026-11", donations: 40, used: 1200, discarded: 2, expired: 3 },
  { month: "2026-12", donations: 12, used: 300, discarded: 1, expired: 0 },
];
const kpis: AdminKpis = {
  stock: [{ blood_group: "O-", available: 6, status: "critical" }],
  expiring_count: 1,
  expiring: [{ unit_number: "U-2026-000042", blood_group: "A+", component: "platelets", expires_on: "2026-12-08" }],
  requests_closed_30d: 6,
  requests_issued_30d: 5,
  fulfilment_rate: 0.833,
  avg_response_hours: 7.5,
  active_donors: 120,
  total_donors: 160,
  pending_donors: 3,
  trend: months,
};
const me: AdminUser = {
  id: 1,
  username: "admin",
  first_name: "Hoda",
  last_name: "Admin",
  email: "a@example.org",
  role: "admin",
  is_active: true,
  preferred_language: "en",
  hospital: null,
  last_login: null,
  date_joined: "2026-01-01T00:00:00Z",
  mfa_enabled: true,
  is_demo_account: false,
};
const staff: AdminUser = { ...me, id: 2, username: "nour", first_name: "Nour", role: "staff" };

describe("S-50 Overview", () => {
  it("shows the KPIs", async () => {
    mockApi({ "GET /dashboard/admin/": () => kpis });
    renderPage(<AdminOverviewPage />, { path: "/en/dashboard/admin" });
    expect(await screen.findByText("120")).toBeTruthy();
    expect(screen.getByText("83")).toBeTruthy();
    expect(screen.getByText("5 of 6 closed requests")).toBeTruthy();
    expect(screen.getByText("U-2026-000042")).toBeTruthy();
  });
});

describe("S-51 Forecasts", () => {
  const forecasts: Forecasts = {
    run_date: "2026-12-06",
    model: "prophet",
    mean_mae: 1.76,
    rows: [{ blood_group: "O+", next_7_days: "110.5", next_30_days: "501.4", model: "prophet", mae: "3.212", recent_30_days: 480 }],
  };

  it("shows the stored forecast with its model and MAE", async () => {
    mockApi({ "GET /admin/forecasts/": () => forecasts });
    renderPage(<ForecastsPage />, { path: "/en/dashboard/admin/forecasts" });
    expect(await screen.findByText("± 1.76 units/day")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("Prophet")).toBeTruthy();
    expect(screen.getByText("501")).toBeTruthy();
  });

  it("says when no forecast exists yet, in Arabic", async () => {
    mockApi({ "GET /admin/forecasts/": () => ({ run_date: null, model: null, mean_mae: null, rows: [] }) });
    renderPage(<ForecastsPage />, { path: "/ar/dashboard/admin/forecasts" });
    expect(await screen.findByText("لا توجد توقعات بعد. تحسبها المهمة اليومية.")).toBeTruthy();
  });
});

describe("S-52 Reports", () => {
  it("shows months and totals, and downloads the CSV", async () => {
    const api = mockApi({ "GET /admin/reports/monthly/": (_b, url) => (url.searchParams.get("export") ? "csv" : months) });
    URL.createObjectURL = () => "blob:x";
    URL.revokeObjectURL = () => undefined;
    HTMLAnchorElement.prototype.click = () => undefined; // jsdom cannot download files
    renderPage(<ReportsPage />, { path: "/en/dashboard/admin/reports" });
    const total = await screen.findByRole("row", { name: /Total/ });
    expect(within(total).getByText("1,500")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => expect(api.calls.filter((c) => c === "GET /admin/reports/monthly/").length).toBe(2));
  });
});

describe("S-53 Users & roles", () => {
  beforeEach(() => session.setUser({ ...me, phone: "" }));
  afterEach(() => session.setUser(null));

  it("does not let an admin change their own role", async () => {
    mockApi({ "GET /admin/users/": () => page([me, staff]) });
    renderPage(<UsersPage />, { path: "/en/dashboard/admin/users" });
    const row = (await screen.findByText("(you)")).closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const panel = await screen.findByRole("dialog");
    expect(within(panel).getByText("You cannot remove your own admin role or deactivate your own account.")).toBeTruthy();
    expect((within(panel).getByLabelText("Role") as HTMLSelectElement).disabled).toBe(true);
  });

  it("changes another user's role", async () => {
    const api = mockApi({ "GET /admin/users/": () => page([me, staff]), "PATCH /admin/users/2/": () => ({ ...staff, role: "lab" }) });
    renderPage(<UsersPage />, { path: "/en/dashboard/admin/users" });
    const row = (await screen.findByText("nour")).closest("tr") as HTMLElement;
    fireEvent.click(within(row).getByRole("button", { name: "Edit" }));
    const panel = await screen.findByRole("dialog");
    fireEvent.change(within(panel).getByLabelText("Role"), { target: { value: "lab" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("User updated")).toBeTruthy();
    expect(api.bodies["PATCH /admin/users/2/"]).toEqual({ role: "lab" });
  });

  it("invites a user (validation, then success)", async () => {
    const api = mockApi({ "GET /admin/users/": () => page([me]), "POST /admin/users/": () => staff });
    renderPage(<UsersPage />, { path: "/en/dashboard/admin/users" });
    fireEvent.click(await screen.findByRole("button", { name: "Invite user" }));
    fireEvent.click(await screen.findByRole("button", { name: "Send invitation" }));
    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: "nour" } });
    fireEvent.change(screen.getByLabelText(/First name/), { target: { value: "Nour" } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "n@example.org" } });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(await screen.findByText("Invitation sent to n@example.org")).toBeTruthy();
    expect(api.bodies["POST /admin/users/"]).toMatchObject({ username: "nour", role: "staff" });
  });

  it("verifies a pending donor after confirmation", async () => {
    const donor: PendingDonor = {
      donor_code: "D-59000",
      full_name: "Youssef Adel",
      masked_national_id: "••••••••••1234",
      governorate: "cairo",
      blood_group: "A+",
      created_at: "2026-12-01T10:00:00Z",
    };
    const api = mockApi({ "GET /admin/donors/pending/": () => page([donor]), "POST /admin/donors/D-59000/verify/": () => donor });
    renderPage(<UsersPage />, { path: "/en/dashboard/admin/users?tab=pending" });
    fireEvent.click(await screen.findByRole("button", { name: "Verify" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/ending in 1234/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Verify" }));
    expect(await screen.findByText("Youssef Adel is verified")).toBeTruthy();
    expect(api.calls).toContain("POST /admin/donors/D-59000/verify/");
  });
});

describe("S-54 Settings", () => {
  const settings: AdminSettings = {
    centre: { name_en: "Main Centre", name_ar: "المركز", address_en: "x", address_ar: "س", governorate: "cairo", opens: "09:00:00", closes: "21:00:00" },
    alert_radius_km: 25,
    contact_phone: "",
    contact_email: "",
        interval_days_male: 90,
        interval_days_female: 120,
        reminders_enabled: true,
        agent_auto_send: true,
        agent_auto_max_donors: 20,
        agent_auto_min_level: "medium",
    thresholds: [{ blood_group: "O-", critical_below: 10, low_below: 25 }],
  };

  it("refuses unordered thresholds and saves valid ones", async () => {
    const api = mockApi({ "GET /admin/settings/": () => settings, "PATCH /admin/settings/": () => settings, "GET /admin/vans/": () => page([]) });
    renderPage(<SettingsPage />, { path: "/en/dashboard/admin/settings" });
    const low = await screen.findByLabelText("Low below");
    fireEvent.change(low, { target: { value: "5" } });
    expect(screen.getByText("For each group, 'low' must be higher than 'critical'.")).toBeTruthy();
    fireEvent.change(low, { target: { value: "30" } });
    const card = screen.getByRole("heading", { name: "Safe-stock levels" }).closest("section, div") as HTMLElement;
    fireEvent.click(within(card.parentElement as HTMLElement).getAllByRole("button", { name: "Save" }).at(-1) as HTMLElement);
    await waitFor(() => expect(api.bodies["PATCH /admin/settings/"]).toEqual({ thresholds: [{ blood_group: "O-", critical_below: 10, low_below: 30 }] }));
  });
});

describe("S-55 / S-56 logs", () => {
  it("filters the audit log by user", async () => {
    const row: AuditRow = { id: 1, created_at: "2026-12-06T08:00:00Z", actor: "nour", action: "unit.discarded", target: "inventory.BloodUnit:1", details: { reason: "x" } };
    const api = mockApi({ "GET /admin/audit-log/": () => ({ ...page([row]), action_groups: ["unit"] }) });
    renderPage(<AuditLogPage />, { path: "/en/dashboard/admin/audit-log" });
    expect(await screen.findByText("unit.discarded")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("User"), { target: { value: "nour" } });
    await waitFor(() => expect(api.calls.filter((c) => c === "GET /admin/audit-log/").length).toBeGreaterThan(1));
  });

  it("shows the demo-mode notice and statuses in the message log, in Arabic", async () => {
    const row: MessageRow = { id: 1, created_at: "2026-12-06T08:00:00Z", channel: "whatsapp", status: "logged", donor_code: "D-50001", campaign_group: "O-", body: "مرحبًا", error: "", sent_at: null };
    mockApi({ "GET /admin/messages/": () => ({ ...page([row]), counts: { logged: 1 }, demo_mode: true }) });
    renderPage(<MessageLogPage />, { path: "/ar/dashboard/admin/messages" });
    expect(await screen.findByText("الوضع التجريبي: تُسجَّل الرسائل في هذا السجل ولا تُرسل إلى أي شخص.")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("سُجِّلت دون إرسال")).toBeTruthy();
  });
});
