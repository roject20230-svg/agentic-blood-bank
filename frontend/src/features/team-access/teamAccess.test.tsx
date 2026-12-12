// @vitest-environment jsdom
/** FR-02b: team access request form (S-04d) and the admin verification queue (S-58). */
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, page, renderPage } from "@/test/render";
import { AccessRequestsPage } from "./components/AccessRequestsPage";
import { RequestAccessPage, validateAccess } from "./components/RequestAccessPage";

afterEach(cleanup);

globalThis.IntersectionObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;

const hospitals = () => [{ id: "kasr-alainy", name: { en: "Kasr Al Ainy", ar: "قصر العيني" } }];

describe("validateAccess", () => {
  const ok = {
    full_name: "Hany Mostafa",
    job_title: "Doctor",
    role: "requester" as const,
    hospital: "kasr-alainy",
    department: "",
    work_email: "hany@hospital.example",
    work_phone: "01011112222",
    licence_number: "",
    accept_rules: true,
  };
  it("accepts a complete request", () => expect(validateAccess(ok)).toEqual({}));
  it("needs a hospital for hospital teams only", () => {
    expect(validateAccess({ ...ok, hospital: "" })).toEqual({ hospital: "required" });
    expect(validateAccess({ ...ok, role: "lab", hospital: "" })).toEqual({});
  });
  it("needs the workplace-call agreement, a real email and phone", () => {
    expect(validateAccess({ ...ok, accept_rules: false, work_email: "x", work_phone: "12" })).toEqual({
      accept_rules: "required",
      work_email: "email",
      work_phone: "phone",
    });
  });
});

describe("request form (/team/request-access)", () => {
  it("sends the request and shows only a reference, no account", async () => {
    const api = mockApi({ "GET /hospitals/": hospitals, "POST /access-requests/": () => ({ code: "TR-2026-ABC234" }) });
    renderPage(<RequestAccessPage />, { path: "/en/team/request-access" });
    expect(screen.getByRole("heading", { name: "Request a team account" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: "Hany Mostafa Saleh" } });
    fireEvent.change(screen.getByLabelText(/Job title/), { target: { value: "Resident doctor" } });
    await screen.findByRole("option", { name: "Kasr Al Ainy" });
    fireEvent.change(screen.getByLabelText(/Your hospital/), { target: { value: "kasr-alainy" } });
    fireEvent.change(screen.getByLabelText(/Work email/), { target: { value: "hany@hospital.example" } });
    fireEvent.change(screen.getByLabelText(/Work phone/), { target: { value: "01011112222" } });
    fireEvent.click(screen.getByLabelText(/call my workplace/));
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Request received")).toBeTruthy();
    expect(screen.getByText("TR-2026-ABC234")).toBeTruthy();
    expect(api.bodies["POST /access-requests/"]).toMatchObject({ role: "requester", hospital: "kasr-alainy", website: "", accept_rules: true, preferred_language: "en" });
  });

  it("does not send without the agreement", () => {
    const api = mockApi({ "GET /hospitals/": hospitals });
    renderPage(<RequestAccessPage />, { path: "/ar/team/request-access" });
    expect(screen.getByRole("heading", { name: "طلب حساب لفريق العمل" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "إرسال الطلب" }));
    expect(api.calls).not.toContain("POST /access-requests/");
  });
});

describe("admin queue (S-58)", () => {
  const row = {
    code: "TR-2026-DEMO01",
    full_name: "Hany Mostafa Saleh",
    job_title: "Resident doctor",
    role: "requester",
    hospital: { slug: "kasr-alainy", name_en: "Kasr Al Ainy", name_ar: "قصر العيني" },
    work_email: "hany@gmail.com",
    personal_email: true,
    status: "pending",
    created_at: "2026-12-12T10:00:00Z",
  };
  const detail = {
    ...row,
    department: "ICU",
    work_phone: "01099999999",
    licence_number: "98765",
    preferred_language: "ar",
    official_phone: "0223650000",
    licence_lookup_url: "https://www.ems.org.eg",
    official_phone_called: "",
    confirmed_by_name: "",
    confirmed_by_title: "",
    licence_checked: false,
    verification_notes: "",
    verified_by: "",
    verified_at: null,
    decided_by: "",
    decided_at: null,
    rejection_reason: "",
    account_username: "",
  };

  it("shows the official number to call and records who confirmed it", async () => {
    const api = mockApi({
      "GET /admin/access-requests/": () => page([row]),
      "GET /admin/access-requests/TR-2026-DEMO01/": () => detail,
      "POST /admin/access-requests/TR-2026-DEMO01/verify/": () => ({ ...detail, status: "verified" }),
    });
    renderPage(<AccessRequestsPage />, { path: "/en/dashboard/admin/access-requests" });
    expect(await screen.findByText("Personal email")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const panel = await screen.findByRole("dialog");
    expect(await within(panel).findByText("0223650000")).toBeTruthy();
    // The licence must be checked before confirming.
    fireEvent.change(within(panel).getByLabelText(/Who confirmed it/), { target: { value: "Dr. Laila" } });
    fireEvent.change(within(panel).getByLabelText(/Their job title/), { target: { value: "HR manager" } });
    fireEvent.click(within(panel).getByRole("button", { name: "The workplace confirmed" }));
    expect(api.calls).not.toContain("POST /admin/access-requests/TR-2026-DEMO01/verify/");
    fireEvent.click(within(panel).getByLabelText(/I checked the licence/));
    fireEvent.click(within(panel).getByRole("button", { name: "The workplace confirmed" }));
    await screen.findByText("Verification recorded.");
    expect(api.bodies["POST /admin/access-requests/TR-2026-DEMO01/verify/"]).toMatchObject({
      confirmed: true,
      confirmed_by_name: "Dr. Laila",
      confirmed_by_title: "HR manager",
      licence_checked: true,
    });
  });
});
