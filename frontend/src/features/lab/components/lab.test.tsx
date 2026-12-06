// @vitest-environment jsdom
/** Screen tests for the lab (S-40, S-41). */
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, page, renderPage } from "@/test/render";
import type { LabUnit, QueueUnit, ScreeningResult } from "../types";
import { LabResultsPage } from "./LabResultsPage";
import { RecordResultsPage } from "./RecordResultsPage";
import { ScreeningQueuePage } from "./ScreeningQueuePage";

afterEach(cleanup);

const summary = { waiting: 6, oldest_waiting_days: 2, tested_today: 3, passed_today: 2, discarded_today: 1 };
const queued: QueueUnit = {
  unit_number: "U-2026-000501",
  blood_group: "O-",
  component: "whole",
  volume_ml: 450,
  collected_on: "2026-12-05",
  expires_on: "2027-01-09",
  need: "critical",
};
const unit: LabUnit = { ...queued, status: "quarantine", screening: null };
const ROUTE = "/:lang/dashboard/lab/units/:unitNumber";
const result: ScreeningResult = {
  unit_number: "U-2026-000499",
  component: "whole",
  hiv: "negative",
  hbv: "negative",
  hcv: "negative",
  syphilis: "reactive",
  malaria: "negative",
  confirmed_group: "A+",
  decision: "discard",
  discard_reason: "Syphilis reactive",
  reactive_markers: ["syphilis"],
  recorded_at: "2026-12-06T08:00:00Z",
};

describe("S-40 Screening queue", () => {
  it("shows KPIs, the queue with the stock need, and sorts", async () => {
    const api = mockApi({ "GET /dashboard/lab/": () => summary, "GET /lab/queue/": () => page([queued]) });
    renderPage(<ScreeningQueuePage />, { path: "/en/dashboard/lab" });
    expect(await screen.findByText("U-2026-000501")).toBeTruthy();
    expect(screen.getByText("Critical")).toBeTruthy();
    expect(screen.getByText("Units waiting")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Order"), { target: { value: "expires_on" } });
    await waitFor(() => expect(api.calls.filter((c) => c === "GET /lab/queue/").length).toBeGreaterThan(1));
  });

  it("is translated in Arabic", async () => {
    mockApi({ "GET /dashboard/lab/": () => summary, "GET /lab/queue/": () => page([queued]) });
    renderPage(<ScreeningQueuePage />, { path: "/ar/dashboard/lab" });
    expect(await screen.findByRole("heading", { name: "قائمة انتظار الفحص" })).toBeTruthy();
    expect(await screen.findByText("حرج")).toBeTruthy();
  });
});

describe("S-41 Record results", () => {
  const markers = ["HIV", "Hepatitis B (HBV)", "Hepatitis C (HCV)", "Syphilis", "Malaria"];
  const choose = (marker: string, value: "Negative" | "Reactive") =>
    fireEvent.click(within(screen.getByRole("radiogroup", { name: marker })).getByLabelText(value));

  it("validates, forces a discard when a marker is reactive, and needs a reason", async () => {
    const api = mockApi({ "GET /lab/units/U-2026-000501/": () => unit });
    renderPage(<RecordResultsPage />, { path: "/en/dashboard/lab/units/U-2026-000501", route: ROUTE });
    fireEvent.click(await screen.findByRole("button", { name: "Save results" }));
    expect(screen.getByText("Choose a result for every marker.")).toBeTruthy();

    markers.forEach((m) => choose(m, "Negative"));
    choose("Hepatitis B (HBV)", "Reactive");
    expect((screen.getByRole("radio", { name: /^Discard/ }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save results" }));
    expect(await screen.findByText("Give a reason for discarding.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.calls).not.toContain("POST /lab/units/U-2026-000501/screening/");
  });

  it("saves a pass after confirmation", async () => {
    const api = mockApi({
      "GET /lab/units/U-2026-000501/": () => unit,
      "POST /lab/units/U-2026-000501/screening/": () => ({ ...unit, status: "available" }),
    });
    renderPage(<RecordResultsPage />, { path: "/en/dashboard/lab/units/U-2026-000501", route: ROUTE });
    await screen.findByRole("radiogroup", { name: "HIV" });
    markers.forEach((m) => choose(m, "Negative"));
    fireEvent.click(screen.getByRole("radio", { name: /^Pass/ }));
    fireEvent.click(screen.getByRole("button", { name: "Save results" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save results" }));
    expect(await screen.findByText("Results saved for U-2026-000501")).toBeTruthy();
    expect(api.bodies["POST /lab/units/U-2026-000501/screening/"]).toEqual({
      hiv: "negative",
      hbv: "negative",
      hcv: "negative",
      syphilis: "negative",
      malaria: "negative",
      confirmed_group: "O-",
      decision: "pass",
      discard_reason: "",
    });
  });

  it("shows recorded results read-only", async () => {
    mockApi({ "GET /lab/units/U-2026-000499/": () => ({ ...unit, unit_number: "U-2026-000499", status: "discarded", screening: result }) });
    renderPage(<RecordResultsPage />, { path: "/en/dashboard/lab/units/U-2026-000499", route: ROUTE });
    expect(await screen.findByText("Results already recorded")).toBeTruthy();
    expect(screen.getByText("Syphilis reactive")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save results" })).toBeNull();
  });
});

describe("Recent results", () => {
  it("lists results with their reactive markers", async () => {
    mockApi({ "GET /lab/results/": () => page([result]) });
    renderPage(<LabResultsPage />, { path: "/en/dashboard/lab/results" });
    expect(await screen.findByText("U-2026-000499")).toBeTruthy();
    expect(screen.getByText("Syphilis")).toBeTruthy();
    expect(within(screen.getByRole("table")).getByText("Discarded")).toBeTruthy();
  });
});
