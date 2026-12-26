// @vitest-environment jsdom
/** S-63 WhatsApp by QR code. */
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { mockApi, renderPage } from "@/test/render";
import type { WhatsAppLinkStatus } from "../types";
import { WhatsAppPage } from "./WhatsAppPage";

afterEach(cleanup);
const status = (s: Partial<WhatsAppLinkStatus>): WhatsAppLinkStatus => ({ state: "ready", qr: "", phone: "", waiting: 0, last_test: null, demo_mode: true, ...s });

describe("S-63 WhatsApp", () => {
  it("asks for the link, then shows the QR code", async () => {
    let now = status({});
    const api = mockApi({
      "GET /admin/whatsapp/link/": () => now,
      "POST /admin/whatsapp/link/": () => (now = status({ state: "qr", qr: "data:image/png;base64,QUJD" })),
    });
    renderPage(<WhatsAppPage />, { path: "/ar/dashboard/admin/whatsapp" });
    fireEvent.click(await screen.findByRole("button", { name: "ربط الواتساب" }));
    expect((await screen.findByRole("img", { name: "رمز QR لربط الواتساب" })).getAttribute("src")).toContain("data:image/png");
    expect(api.bodies["POST /admin/whatsapp/link/"]).toEqual({ action: "link" });
  });

  it("says how to start the program when it is closed", async () => {
    mockApi({ "GET /admin/whatsapp/link/": () => status({ state: "offline" }) });
    renderPage(<WhatsAppPage />, { path: "/en/dashboard/admin/whatsapp" });
    expect(await screen.findByText("Run: npm start")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Link WhatsApp" })).toBeNull();
  });

  it("sends a test and confirms before unlinking", async () => {
    const api = mockApi({
      "GET /admin/whatsapp/link/": () => status({ state: "connected", phone: "•••5678" }),
      "POST /admin/whatsapp/link/": () => status({ state: "connected", phone: "•••5678", last_test: { status: "sent", error: "" } }),
    });
    renderPage(<WhatsAppPage />, { path: "/en/dashboard/admin/whatsapp" });
    fireEvent.click(await screen.findByRole("button", { name: "Send a test to this phone" }));
    expect(await screen.findByText(/test message was sent/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Unlink" }));
    await screen.findByText(/Linked:/);
    expect(api.bodies["POST /admin/whatsapp/link/"]).toEqual({ action: "logout" });
  });
});
