// @vitest-environment jsdom
/** Next steps, grouped menu, tour, live demo (S-62) and phone cards. */
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { navigationFor } from "@/app/dashboard/navigation";
import { Sidebar } from "@/app/dashboard/Sidebar";
import { DataTable } from "@/design-system";
import type { StaffToday } from "@/features/staff/types";
import { en } from "@/i18n/en";
import { mockApi, renderPage } from "@/test/render";
import type { DemoResult, DemoState } from "./api";
import { whatsappShareUrl } from "./api";
import { DemoShowPage } from "./components/DemoShowPage";
import { NextSteps } from "./components/NextSteps";
import { Tour } from "./components/Tour";
import { staffSteps } from "./logic";

const setPhone = (phone: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: query.includes("max-width") ? phone : true, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
};
beforeEach(() => {
  localStorage.clear();
  setPhone(false);
});
afterEach(cleanup);

const today = { urgent_to_verify: 2, requests_due_today: 1, units_expiring_3d: 4, outreach_drafts: 3, van_reports_new: 1 } as StaffToday;

describe("What needs you now", () => {
  it("shows at most three tasks, most urgent first", () => {
    const steps = staffSteps(today, en, String);
    expect(steps.map((s) => s.key)).toEqual(["urgent", "due", "expiring"]);
    expect(steps[0]?.title).toBe("Urgent requests to verify: 2");
  });
  it("says so when there is nothing to do", () => {
    renderPage(<NextSteps steps={[]} />, { path: "/en/dashboard/staff" });
    expect(screen.getByText("You are all caught up")).toBeTruthy();
  });
});

describe("Grouped admin menu", () => {
  it("has four groups and opens the one that is clicked", () => {
    const groups = navigationFor("admin", en);
    expect(groups.map((g) => g.label)).toEqual(["Follow-up", "Blood bank", "People & hospitals", "Settings & logs"]);
    renderPage(<Sidebar groups={groups} collapsed={false} layoutId="t" />, { path: "/en/dashboard/admin" });
    expect(screen.queryByRole("link", { name: "Audit log" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Settings & logs" }));
    expect(screen.getByRole("link", { name: "Audit log" })).toBeTruthy();
  });
  it("keeps the group of the current page open", () => {
    renderPage(<Sidebar groups={navigationFor("admin", en)} collapsed={false} layoutId="t" />, { path: "/en/dashboard/admin/users" });
    expect(screen.getByRole("link", { name: "Hospitals" })).toBeTruthy();
  });
});

describe("Tour", () => {
  it("opens once per role and can be skipped", async () => {
    renderPage(<Tour role="lab" />, { path: "/en/dashboard/lab" });
    expect(await screen.findByText("Welcome to the lab")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    expect(localStorage.getItem("bb.tour.lab")).toBe("1");
    cleanup();
    renderPage(<Tour role="lab" />, { path: "/en/dashboard/lab" });
    expect(screen.queryByText("Welcome to the lab")).toBeNull();
  });
});

const show: DemoResult = {
  blood_group: "O+",
  stock_before: 86,
  stock_after: 2,
  started_at: "2026-12-23T12:00:00Z",
  ends_at: "2026-12-23T12:30:00Z",
  decision: { action: "auto_sent", level: "critical", reason: { en: "Two units left.", ar: "وحدتان." }, days_of_cover: 0.1 },
  messages: 20,
  message_text: { en: "Our O+ stock is low & urgent.", ar: "المخزون منخفض" },
  briefing: null,
  llm_provider: "template",
};
const idle: DemoState = {
  enabled: true,
  groups: [
    { blood_group: "O+", available: 86, donors_available: 40, ready: true },
    { blood_group: "O-", available: 6, donors_available: 3, ready: false },
  ],
  show: null,
  whatsapp_ready: false,
};

describe("S-62 Live demo", () => {
  it("starts, tells the story and puts the stock back", async () => {
    let state = idle;
    const api = mockApi({
      "GET /admin/demo-show/": () => state,
      "POST /admin/demo-show/": () => (state = { ...idle, groups: [], show }),
      "DELETE /admin/demo-show/": () => (state = idle),
    });
    renderPage(<DemoShowPage />, { path: "/en/dashboard/admin/demo" });
    expect((await screen.findByRole("radio", { name: /O−/ })).hasAttribute("disabled")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Start the demo" }));
    expect(await screen.findByText("Two units left.")).toBeTruthy();
    expect(api.bodies["POST /admin/demo-show/"]).toEqual({ blood_group: "O+" });
    expect(screen.getByText("Donors alerted: 20")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Send to the team's phones" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "End and put the stock back" }));
    expect(await screen.findByRole("button", { name: "Start the demo" })).toBeTruthy();
  });
  it("is refused outside the demo site", async () => {
    mockApi({ "GET /admin/demo-show/": () => ({ ...idle, enabled: false, groups: [] }) });
    renderPage(<DemoShowPage />, { path: "/en/dashboard/admin/demo" });
    expect(await screen.findByText(/only works on the demo site/)).toBeTruthy();
  });
  it("escapes the message in the WhatsApp link", () => {
    expect(whatsappShareUrl("O+ low & urgent")).toBe("https://wa.me/?text=O%2B%20low%20%26%20urgent");
  });
});

describe("DataTable on phones", () => {
  it("shows every column as label and value, and opens the row", async () => {
    setPhone(true);
    let opened = "";
    renderPage(
      <DataTable
        caption="Units"
        columns={[
          { key: "id", header: "Unit", render: (r: { id: string; status: string }) => r.id },
          { key: "status", header: "Status", render: (r) => r.status },
          { key: "actions", header: "x", render: () => <button type="button">Discard</button> },
        ]}
        rows={[{ id: "U-1", status: "Available" }]}
        getRowId={(r) => r.id}
        emptyTitle="None"
        onRowClick={(r) => (opened = r.id)}
      />,
      { path: "/en" },
    );
    expect(screen.queryByRole("table")).toBeNull();
    const list = within(screen.getByRole("region", { name: "Units" }));
    expect(list.getByText("Status").nextElementSibling?.textContent).toBe("Available");
    expect(list.getByRole("button", { name: "Discard" })).toBeTruthy();
    fireEvent.click(list.getByRole("button", { name: "Details U-1" }));
    await waitFor(() => expect(opened).toBe("U-1"));
  });
});
