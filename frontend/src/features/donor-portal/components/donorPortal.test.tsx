// @vitest-environment jsdom
/** Screen tests for the donor dashboard (S-10 … S-12). */
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, page, renderPage } from "@/test/render";
import type { Certificate, DonorHome, OwnDonation, Preferences } from "../types";
import { CertificatePage } from "./CertificatePage";
import { DonationHistoryPage } from "./DonationHistoryPage";
import { DonorHomePage } from "./DonorHomePage";
import { PreferencesPage } from "./PreferencesPage";

afterEach(cleanup);

const home: DonorHome = {
  first_name: "Mona",
  donor_code: "D-49999",
  blood_group: "O-",
  eligible: false,
  last_donation: "2026-10-27",
  next_eligible_date: "2027-01-25",
  days_left: 50,
  donations_count: 3,
  total_volume_ml: 1350,
  alerts_active: true,
  alerts: [{ blood_group: "O-", status: "critical", exact: true }],
  places: [],
};
const donation: OwnDonation = { id: 7, donated_on: "2026-10-27", place: { en: "Main Blood Bank Centre", ar: "المركز الرئيسي لبنك الدم" }, volume_ml: 450, certificate_no: "BB-2026-000007" };
const certificate: Certificate = { ...donation, donor_name: "Mona Adel", donor_code: "D-49999", blood_group: "O-" };
const prefs: Preferences = {
  notify_whatsapp: true,
  notify_email: false,
  quiet_start: null,
  quiet_end: null,
  paused_until: null,
  consent_messages: true,
  consent_updated_at: "2026-09-01T09:00:00Z",
  has_email: false,
  latitude: null,
  longitude: null,
  max_pause_days: 180,
  history: [{ consent_messages: true, notify_whatsapp: true, notify_email: false, source: "signup", recorded_at: "2026-09-01T09:00:00Z" }],
};

describe("S-10 Donor home", () => {
  it("shows the next eligible date, totals and the group-needed alert", async () => {
    mockApi({ "GET /me/donor/": () => home });
    renderPage(<DonorHomePage />, { path: "/en/dashboard/donor" });
    expect(await screen.findByRole("heading", { name: "Hello, Mona" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /You can donate again on/ })).toBeTruthy();
    expect(screen.getByText(/50 days to go/)).toBeTruthy();
    expect(screen.getByRole("progressbar")).toBeTruthy();
    expect(screen.getByText("O- is critical right now. Your donation can help today.")).toBeTruthy();
  });

  it("says when the donor can give today, in Arabic", async () => {
    mockApi({ "GET /me/donor/": () => ({ ...home, eligible: true, days_left: 0, alerts: [] }) });
    renderPage(<DonorHomePage />, { path: "/ar/dashboard/donor" });
    expect(await screen.findByText("يمكنك التبرع اليوم")).toBeTruthy();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

describe("S-11 Donation history", () => {
  it("lists own donations and opens a certificate", async () => {
    mockApi({ "GET /me/donations/": () => page([donation]) });
    renderPage(<DonationHistoryPage />, { path: "/en/dashboard/donor/donations" });
    expect(await screen.findByText("BB-2026-000007")).toBeTruthy();
    expect(screen.getByText("450 ml")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "View certificate" }));
    expect(await screen.findByText("navigated")).toBeTruthy();
  });

  it("renders a printable certificate", async () => {
    mockApi({ "GET /me/donations/7/certificate/": () => certificate });
    renderPage(<CertificatePage />, { path: "/en/dashboard/donor/donations/7/certificate", route: "/:lang/dashboard/donor/donations/:id/certificate" });
    expect(await screen.findByText(/This certifies that Mona Adel \(donor code D-49999\) donated 450 ml/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Print or save as PDF" })).toBeTruthy();
  });
});

describe("S-12 Messages & consent", () => {
  it("toggles a channel and shows the consent history", async () => {
    const api = mockApi({
      "GET /me/preferences/": () => prefs,
      "PATCH /me/preferences/": () => ({ ...prefs, quiet_start: "22:00:00", quiet_end: "07:00:00" }),
    });
    renderPage(<PreferencesPage />, { path: "/en/dashboard/donor/preferences" });
    const email = await screen.findByRole("switch", { name: "Email messages" });
    expect(email.hasAttribute("disabled")).toBe(true); // no email address on the account
    expect(screen.getByText(/Messages allowed · WhatsApp messages · sign-up/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/^From/), { target: { value: "22:00" } });
    fireEvent.change(screen.getByLabelText(/^To/), { target: { value: "07:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Save quiet hours" }));
    expect(await screen.findByText("Preferences saved")).toBeTruthy();
    expect(api.bodies["PATCH /me/preferences/"]).toEqual({ quiet_start: "22:00", quiet_end: "07:00" });
  });

  it("asks before stopping all alerts", async () => {
    const api = mockApi({
      "GET /me/preferences/": () => prefs,
      "PATCH /me/preferences/": () => ({ ...prefs, consent_messages: false }),
    });
    renderPage(<PreferencesPage />, { path: "/en/dashboard/donor/preferences" });
    fireEvent.click(await screen.findByRole("button", { name: "Stop all alerts" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stop all alerts" }));
    await waitFor(() => expect(api.bodies["PATCH /me/preferences/"]).toEqual({ consent_messages: false }));
  });

  it("shows a translated error when the last channel is switched off", async () => {
    mockApi({
      "GET /me/preferences/": () => prefs,
      "PATCH /me/preferences/": () => {
        throw { status: 400, body: { error: { code: "validation_failed", message: "x", details: { fields: { notify_whatsapp: ["x"] } } } } };
      },
    });
    renderPage(<PreferencesPage />, { path: "/ar/dashboard/donor/preferences" });
    fireEvent.click(await screen.findByRole("switch", { name: "رسائل واتساب" }));
    expect(await screen.findByText("أبقِ قناة واحدة على الأقل مفعّلة، أو أوقف جميع التنبيهات.")).toBeTruthy();
  });
});
