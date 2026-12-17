// @vitest-environment jsdom
/** Donor self-service: privacy centre (FR-57), booking (FR-49), journey (FR-51). */
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, renderPage } from "@/test/render";
import { BookingPage, JourneyCard, PrivacyCentrePage } from "./components";

afterEach(cleanup);

describe("donor self-service", () => {
  it("privacy centre lists who opened the file", async () => {
    mockApi({ "GET /me/privacy/": () => ({ access_log: [{ at: "2026-12-10T10:00:00Z", role: "staff" }], deletion_requested_at: null }) });
    renderPage(<PrivacyCentrePage />, { path: "/en/dashboard/donor/privacy" });
    expect(await screen.findByText("Who opened my file")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ask to erase my account" })).toBeTruthy();
  });

  it("books a time", async () => {
    const api = mockApi({
      "GET /me/appointments/": () => ({ appointments: [], centres: [{ id: 1, en: "Main centre", ar: "المركز", address_en: "", address_ar: "" }], first_day: "2026-12-18", last_day: "2027-01-16" }),
      "POST /me/appointments/": () => ({ code: "BK-ABC123", centre: { id: 1, en: "Main centre", ar: "المركز" }, day: "2026-12-20", slot: "morning", status: "booked" }),
    });
    renderPage(<BookingPage />, { path: "/en/dashboard/donor/booking" });
    fireEvent.change(await screen.findByLabelText(/Day/), { target: { value: "2026-12-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Book" }));
    await screen.findByText(/BK-ABC123/);
    expect(api.bodies["POST /me/appointments/"]).toEqual({ centre: 1, day: "2026-12-20", slot: "morning" });
  });

  it("journey never shows a screening result", async () => {
    mockApi({ "GET /me/journey/": () => ({ donations: [{ donated_on: "2026-11-01", stage: "ended" }], helped: 0 }) });
    renderPage(<JourneyCard />, { path: "/en/dashboard/donor" });
    expect(await screen.findByText(/This donation's journey has ended/)).toBeTruthy();
  });
});
