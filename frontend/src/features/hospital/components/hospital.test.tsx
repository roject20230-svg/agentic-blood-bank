// @vitest-environment jsdom
/** Screen tests for the hospital dashboard (S-20 … S-23). */
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, page, renderPage } from "@/test/render";
import { RequestsPage } from "@/features/staff/components/RequestsPage";
import type { HospitalUrgent, OwnRequest, OwnRequestDetail } from "../types";
import { MyRequestsPage } from "./MyRequestsPage";
import { NewRequestPage } from "./NewRequestPage";
import { RequestDetailPage } from "./RequestDetailPage";
import { UrgentConfirmPage } from "./UrgentConfirmPage";

afterEach(cleanup);

const summary = { hospital: { en: "Kasr Al Ainy", ar: "قصر العيني" }, open: 2, pending: 1, issued_this_month: 3, urgent_to_confirm: 1 };
const row: OwnRequest = {
  code: "HR-2026-10001",
  blood_group: "A+",
  component: "rbc",
  units: 2,
  reserved_count: 1,
  issued_count: 0,
  urgency: "urgent",
  needed_by: "2026-12-07T10:00:00Z",
  patient_ref: "KA-1180",
  status: "partial",
  reject_reason: "",
  from_urgent: null,
  issued_at: null,
  created_at: "2026-12-06T10:00:00Z",
};
const detail: OwnRequestDetail = {
  ...row,
  status: "pending",
  reserved_count: 0,
  can_cancel: true,
  can_edit: true,
  units_list: [],
  timeline: [{ event: "created", at: "2026-12-06T10:00:00Z" }],
};
const urgent: HospitalUrgent = {
  code: "UR-2026-00088",
  ward: "Surgery",
  blood_group: "B-",
  component: "rbc",
  units: 2,
  urgency: "urgent",
  needed_by: "2026-12-07T08:00:00Z",
  patient_ref: "KA-3310",
  contact_name: "Dr. Hany Saleh",
  stage: "received",
  rejected: false,
  confirmed: false,
  hospital_confirmed_at: null,
  created_at: "2026-12-06T09:00:00Z",
};

describe("S-20 My requests", () => {
  it("shows the KPIs and the hospital's requests, and filters by status", async () => {
    const api = mockApi({
      "GET /dashboard/hospital/": () => summary,
      "GET /hospital/requests/": () => page([row]),
    });
    renderPage(<MyRequestsPage />, { path: "/en/dashboard/hospital" });
    expect(await screen.findByText("HR-2026-10001")).toBeTruthy();
    expect(screen.getByText("KA-1180")).toBeTruthy();
    expect(screen.getByText("Urgent requests to confirm")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Status"), { target: { value: "issued" } });
    await waitFor(() => expect(api.calls.filter((c) => c === "GET /hospital/requests/").length).toBeGreaterThan(1));
  });

  it("is fully translated in Arabic", async () => {
    mockApi({ "GET /dashboard/hospital/": () => summary, "GET /hospital/requests/": () => page([row]) });
    renderPage(<MyRequestsPage />, { path: "/ar/dashboard/hospital" });
    expect(await screen.findByRole("heading", { name: "طلباتي" })).toBeTruthy();
    expect(screen.getByText("طلبات عاجلة بانتظار التأكيد")).toBeTruthy();
  });
});

describe("S-21 New request", () => {
  it("validates the form and never sends a phone number as the file number", async () => {
    const api = mockApi({ "POST /hospital/requests/": () => detail });
    renderPage(<NewRequestPage />, { path: "/en/dashboard/hospital/requests/new" });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findAllByText("This field is required.")).not.toHaveLength(0);

    fireEvent.click(screen.getByRole("radio", { name: "A+" }));
    fireEvent.click(screen.getByRole("radio", { name: /Urgent/ }));
    fireEvent.change(screen.getByLabelText(/Patient file number/), { target: { value: "01012345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText(/looks like a phone number/)).toBeTruthy();
    expect(api.calls).not.toContain("POST /hospital/requests/");
  });

  it("sends a valid request and confirms with a toast", async () => {
    const api = mockApi({ "POST /hospital/requests/": () => detail });
    renderPage(<NewRequestPage />, { path: "/en/dashboard/hospital/requests/new" });
    fireEvent.click(screen.getByRole("radio", { name: "A+" }));
    fireEvent.click(screen.getByRole("radio", { name: /Critical/ }));
    fireEvent.change(screen.getByLabelText(/^Units/), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/Patient file number/), { target: { value: "KA-2291" } });
    fireEvent.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Request HR-2026-10001 sent to the blood bank")).toBeTruthy();
    expect(api.bodies["POST /hospital/requests/"]).toEqual({
      blood_group: "A+",
      component: "rbc",
      units: 3,
      urgency: "critical",
      patient_ref: "KA-2291",
    });
  });
});

describe("S-22 Request detail", () => {
  it("shows the timeline and cancels a waiting request", async () => {
    const api = mockApi({
      "GET /hospital/requests/HR-2026-10001/": () => detail,
      "POST /hospital/requests/HR-2026-10001/cancel/": () => ({ ...detail, status: "cancelled", can_cancel: false }),
    });
    renderPage(<RequestDetailPage />, { path: "/en/dashboard/hospital/requests/HR-2026-10001", route: "/:lang/dashboard/hospital/requests/:code" });
    expect(await screen.findByText("Request sent")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel request" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel request" }));
    expect(await screen.findByText("Request cancelled")).toBeTruthy();
    expect(api.calls).toContain("POST /hospital/requests/HR-2026-10001/cancel/");
  });
});

describe("editing a waiting request", () => {
  it("lets the hospital correct it", async () => {
    let current = detail;
    const api = mockApi({
      "GET /hospital/requests/HR-2026-10001/": () => current,
      "PUT /hospital/requests/HR-2026-10001/": () => (current = { ...detail, units: 4 }),
    });
    renderPage(<RequestDetailPage />, { path: "/en/dashboard/hospital/requests/HR-2026-10001", route: "/:lang/dashboard/hospital/requests/:code" });
    fireEvent.click(await screen.findByRole("button", { name: "Edit request" }));
    fireEvent.change(screen.getByLabelText(/^Units/), { target: { value: "4" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Request updated")).toBeTruthy();
    expect(api.bodies["PUT /hospital/requests/HR-2026-10001/"]).toEqual({ blood_group: "A+", component: "rbc", units: 4, urgency: "urgent", patient_ref: "KA-1180" });
  });

  it("opens the notified request for staff, who can correct it", async () => {
    const staffRow = {
      ...row, status: "pending" as const, reserved_count: 0, hospital: summary.hospital, notes: "", requested_by: "Dr",
      source_urgent_code: null, can_edit: true, reserved_units: [], suggested_units: [],
    };
    const api = mockApi({
      "GET /hospital-requests/": () => page([staffRow]),
      "GET /hospital-requests/HR-2026-10001/": () => staffRow,
      "PUT /hospital-requests/HR-2026-10001/": () => staffRow,
    });
    renderPage(<RequestsPage />, { path: "/en/dashboard/staff/requests?code=HR-2026-10001" });
    const panel = await screen.findByRole("dialog");
    fireEvent.click(await within(panel).findByRole("button", { name: "Edit" }));
    fireEvent.click(within(panel).getByRole("radio", { name: "O−" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Request updated")).toBeTruthy();
    expect(api.bodies["PUT /hospital-requests/HR-2026-10001/"]).toMatchObject({ blood_group: "O-", units: 2 });
  });
});

describe("S-23 Confirm urgent requests", () => {
  it("requires a reason to reject, and confirms", async () => {
    const api = mockApi({
      "GET /hospital/urgent-requests/": () => page([urgent]),
      "POST /hospital/urgent-requests/UR-2026-00088/reject/": () => ({ ...urgent, rejected: true }),
      "POST /hospital/urgent-requests/UR-2026-00088/confirm/": () => ({ ...urgent, confirmed: true }),
    });
    renderPage(<UrgentConfirmPage />, { path: "/en/dashboard/hospital/urgent" });
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));
    let dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(api.calls).not.toContain("POST /hospital/urgent-requests/UR-2026-00088/reject/");
    fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: "We did not send it" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(await screen.findByText("Request rejected")).toBeTruthy();
    expect(api.bodies["POST /hospital/urgent-requests/UR-2026-00088/reject/"]).toEqual({ reason: "We did not send it" });

    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Request confirmed")).toBeTruthy();
  });
});
