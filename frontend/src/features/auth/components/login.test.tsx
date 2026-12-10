// @vitest-environment jsdom
/** Two separate logins (FR-02): donor page, staff page, and the right redirects. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { navigationFor } from "@/app/dashboard/navigation";
import { RequireRole } from "@/app/dashboard/RequireRole";
import { en } from "@/i18n/en";
import { I18nContext } from "@/i18n/I18nProvider";
import { dirOf } from "@/i18n/lang";
import { tokenStore } from "@/lib/api";
import { mockApi, renderPage } from "@/test/render";
import { session } from "../session";
import { LoginPage, StaffLoginPage } from "./LoginPage";

afterEach(() => {
  cleanup();
  // A successful login keeps the user in the session: start every test logged out.
  session.setUser(null);
  tokenStore.clear();
});

// jsdom has no IntersectionObserver (used by the donor page's floating decor).
globalThis.IntersectionObserver ??= class {
  observe() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver;

const user = { id: 1, username: "staff", first_name: "Salma", last_name: "", email: "", phone: "", role: "staff", preferred_language: "en" };

describe("donor login (/login)", () => {
  it("offers both choices and links the staff login in small text", async () => {
    renderPage(<LoginPage />, { path: "/en/login" });
    expect(screen.getByRole("heading", { name: "Donor login" })).toBeTruthy();
    const choices = screen.getByRole("navigation", { name: "Choose how you log in" });
    expect(choices.querySelector('[aria-current="page"]')?.textContent).toBe("Donor login");
    expect(screen.getAllByRole("link", { name: "Staff login" }).length).toBe(2);
  });

  it("logs in through the donor portal", async () => {
    const api = mockApi({ "POST /auth/login/": () => ({ access: "a", refresh: "r", user: { ...user, role: "donor" } }) });
    renderPage(<LoginPage />, { path: "/en/login" });
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: "donor" } });
    fireEvent.change(screen.getByLabelText(/Password/, { selector: "input" }), { target: { value: "secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText("navigated");
    expect(api.bodies["POST /auth/login/"]).toEqual({ username: "donor", password: "secret-123", portal: "donor" });
  });
});

describe("staff login (/staff/login)", () => {
  it("has its own header and sends portal=staff", async () => {
    const api = mockApi({ "POST /auth/login/": () => ({ access: "a", refresh: "r", user }) });
    renderPage(<StaffLoginPage />, { path: "/ar/staff/login" });
    expect(screen.getByRole("heading", { name: "دخول فريق العمل" })).toBeTruthy();
    expect(screen.getByText("بوابة فريق العمل")).toBeTruthy();
    expect(screen.getByText("بنك الدم، وزارة الصحة، المستشفيات، المختبر")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/اسم المستخدم/), { target: { value: "staff" } });
    fireEvent.change(screen.getByLabelText(/كلمة المرور/, { selector: "input" }), { target: { value: "secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    await screen.findByText("navigated");
    expect(api.bodies["POST /auth/login/"]).toMatchObject({ portal: "staff" });
  });

  it("shows the neutral error and points donors to their page", async () => {
    mockApi({
      "POST /auth/login/": () => {
        throw { status: 401, body: { error: { code: "invalid_credentials", message: "x", details: {} } } };
      },
    });
    renderPage(<StaffLoginPage />, { path: "/en/staff/login" });
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: "donor" } });
    fireEvent.change(screen.getByLabelText(/Password/, { selector: "input" }), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByText("Username or password is incorrect. Donors use the donor login.")).toBeTruthy();
  });
});

describe("route guard", () => {
  const guard = (roles: Parameters<typeof RequireRole>[0]["roles"], path: string) =>
    render(
      <I18nContext.Provider value={{ lang: "en", dir: dirOf("en"), t: en }}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/:lang/dashboard/x" element={<RequireRole roles={roles}><p>secret</p></RequireRole>} />
            <Route path="/en/login" element={<p>donor login page</p>} />
            <Route path="/en/staff/login" element={<p>staff login page</p>} />
          </Routes>
        </MemoryRouter>
      </I18nContext.Provider>,
    );

  it("sends staff-only screens to the staff login and donor screens to the donor login", () => {
    guard(["staff", "admin"], "/en/dashboard/x");
    expect(screen.getByText("staff login page")).toBeTruthy();
    cleanup();
    guard(["donor"], "/en/dashboard/x");
    expect(screen.getByText("donor login page")).toBeTruthy();
  });

  // The whole dashboard is wrapped in a guard without roles (DashboardLayout): it must pick the login from the URL.
  it("the outer dashboard guard sends staff sections to the staff login (FR-02)", () => {
    const outer = (path: string) =>
      render(
        <I18nContext.Provider value={{ lang: "en", dir: dirOf("en"), t: en }}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/:lang/dashboard/*" element={<RequireRole><p>secret</p></RequireRole>} />
              <Route path="/en/login" element={<p>donor login page</p>} />
              <Route path="/en/staff/login" element={<p>staff login page</p>} />
            </Routes>
          </MemoryRouter>
        </I18nContext.Provider>,
      );
    for (const path of ["/en/dashboard/staff/agents", "/en/dashboard/admin", "/en/dashboard/lab", "/en/dashboard/hospital"]) {
      outer(path);
      expect(screen.getByText("staff login page"), path).toBeTruthy();
      cleanup();
    }
    for (const path of ["/en/dashboard/donor", "/en/dashboard", "/en/dashboard/staffing"]) {
      outer(path);
      expect(screen.getByText("donor login page"), path).toBeTruthy();
      cleanup();
    }
  });
});

describe("navigation", () => {
  const STAFF_ONLY = /dashboard\/(staff|admin|lab)/;

  it("never shows staff, AI or admin screens to donors, hospitals or the lab outside their scope", () => {
    for (const role of ["donor", "requester"] as const) {
      const paths = navigationFor(role, en).map((e) => e.path);
      expect(paths.filter((p) => STAFF_ONLY.test(p)), role).toEqual([]);
    }
    const lab = navigationFor("lab", en).map((e) => e.path);
    expect(lab.filter((p) => /staff|admin|agents/.test(p))).toEqual([]);
  });

  it("shows the AI agents page (S-57) to staff and admin only", () => {
    const has = (role: Parameters<typeof navigationFor>[0]) => navigationFor(role, en).some((e) => e.path.endsWith("/agents"));
    expect(has("staff")).toBe(true);
    expect(has("admin")).toBe(true);
    expect(has("donor") || has("requester") || has("lab")).toBe(false);
  });
});
