// @vitest-environment jsdom
/** Three separate login tabs (FR-02): donor, medical team, hospital, and the right redirects. */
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
import { readLastPortal } from "../lastPortal";
import { CreateAccountPage } from "./CreateAccountPage";
import { HospitalLoginPage, LoginPage, StaffLoginPage } from "./LoginPage";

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
  it("offers Log in | Create account, then the four login tabs", async () => {
    renderPage(<LoginPage />, { path: "/en/login" });
    expect(screen.getByRole("heading", { name: "Donor login" })).toBeTruthy();
    const modes = screen.getByRole("navigation", { name: "Log in or create an account" });
    expect([...modes.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Log in", "Create account"]);
    expect(modes.querySelector('[aria-current="page"]')?.textContent).toBe("Log in");
    const choices = screen.getByRole("navigation", { name: "Choose how you log in" });
    expect([...choices.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["Donor", "Medical team", "Hospital", "Admin"]);
    expect(choices.querySelector('[aria-current="page"]')?.textContent).toBe("Donor");
  });

  it("create account: donors sign up at once, team and hospital send a request", async () => {
    renderPage(<CreateAccountPage />, { path: "/en/create-account" });
    expect(screen.getByRole("heading", { name: "Create an account" })).toBeTruthy();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toContain("/en/become-a-donor");
    expect(hrefs).toContain("/en/team/request-access?role=staff");
    expect(hrefs).toContain("/en/team/request-access?role=requester");
  });

  it("remembers the last login tab for the header's Log in button", async () => {
    renderPage(<StaffLoginPage />, { path: "/en/staff/login" });
    expect(readLastPortal()).toBe("staff");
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

describe("medical team login (/staff/login)", () => {
  it("has its own header and sends portal=staff", async () => {
    const api = mockApi({ "POST /auth/login/": () => ({ access: "a", refresh: "r", user }) });
    renderPage(<StaffLoginPage />, { path: "/ar/staff/login" });
    expect(screen.getByRole("heading", { name: "دخول الفريق الطبي" })).toBeTruthy();
    expect(screen.getByText("بوابة الفريق الطبي")).toBeTruthy();
    expect(screen.getByText("موظفو بنك الدم والمختبر ومسؤولو النظام")).toBeTruthy();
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
    expect(await screen.findByText("Username or password is incorrect. Donors and hospitals use their own tabs.")).toBeTruthy();
  });
});

describe("two-step login (FR-01b)", () => {
  it("shows the QR code the first time, then sends the 6-digit code", async () => {
    const api = mockApi({
      "POST /auth/login/": () => ({ mfa: "setup", mfa_token: "tok", secret: "ABCDEF", otpauth_url: "otpauth://totp/x?secret=ABCDEF" }),
      "POST /auth/login/mfa/": () => ({ access: "a", refresh: "r", user }),
    });
    renderPage(<StaffLoginPage />, { path: "/en/staff/login" });
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: "sara" } });
    fireEvent.change(screen.getByLabelText(/Password/, { selector: "input" }), { target: { value: "secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    expect(await screen.findByRole("heading", { name: "Set up two-step login" })).toBeTruthy();
    expect(screen.getByText("ABCDEF")).toBeTruthy();
    expect(session.getUser()).toBeNull(); // no tokens before the code
    fireEvent.change(screen.getByLabelText(/6-digit code/), { target: { value: "123 456" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await screen.findByText("navigated");
    expect(api.bodies["POST /auth/login/mfa/"]).toEqual({ mfa_token: "tok", code: "123456" });
  });

  it("explains a wrong code and lets the person try again", async () => {
    mockApi({
      "POST /auth/login/": () => ({ mfa: "required", mfa_token: "tok" }),
      "POST /auth/login/mfa/": () => {
        throw { status: 401, body: { error: { code: "invalid_mfa_code", message: "x", details: {} } } };
      },
    });
    renderPage(<StaffLoginPage />, { path: "/ar/staff/login" });
    fireEvent.change(screen.getByLabelText(/اسم المستخدم/), { target: { value: "sara" } });
    fireEvent.change(screen.getByLabelText(/كلمة المرور/, { selector: "input" }), { target: { value: "secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    expect(await screen.findByRole("heading", { name: "أدخل الرمز المكوّن من 6 أرقام" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/الرمز/), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "تأكيد" }));
    expect(await screen.findByText(/الرمز غير صحيح/)).toBeTruthy();
  });
});

describe("hospital login (/hospital/login)", () => {
  it("has its own header, marks its tab and sends portal=hospital", async () => {
    const api = mockApi({ "POST /auth/login/": () => ({ access: "a", refresh: "r", user: { ...user, username: "hospital", role: "requester" } }) });
    renderPage(<HospitalLoginPage />, { path: "/en/hospital/login" });
    expect(screen.getByRole("heading", { name: "Hospital login" })).toBeTruthy();
    expect(screen.getByText("Hospital portal")).toBeTruthy();
    const choices = screen.getByRole("navigation", { name: "Choose how you log in" });
    expect(choices.querySelector('[aria-current="page"]')?.textContent).toBe("Hospital");
    fireEvent.change(screen.getByLabelText(/Username/), { target: { value: "hospital" } });
    fireEvent.change(screen.getByLabelText(/Password/, { selector: "input" }), { target: { value: "secret-123" } });
    fireEvent.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByText("navigated");
    expect(api.bodies["POST /auth/login/"]).toEqual({ username: "hospital", password: "secret-123", portal: "hospital" });
  });

  it("is in Arabic on /ar", () => {
    renderPage(<HospitalLoginPage />, { path: "/ar/hospital/login" });
    expect(screen.getByRole("heading", { name: "دخول المستشفيات" })).toBeTruthy();
    expect(screen.getByText("بوابة المستشفيات")).toBeTruthy();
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
            <Route path="/en/hospital/login" element={<p>hospital login page</p>} />
          </Routes>
        </MemoryRouter>
      </I18nContext.Provider>,
    );

  it("sends each screen to its own login tab", () => {
    guard(["staff", "admin"], "/en/dashboard/x");
    expect(screen.getByText("staff login page")).toBeTruthy();
    cleanup();
    guard(["requester"], "/en/dashboard/x");
    expect(screen.getByText("hospital login page")).toBeTruthy();
    cleanup();
    guard(["donor"], "/en/dashboard/x");
    expect(screen.getByText("donor login page")).toBeTruthy();
  });

  // The whole dashboard is wrapped in a guard without roles (DashboardLayout): it must pick the login from the URL.
  it("the outer dashboard guard sends team sections to their login tab (FR-02)", () => {
    const outer = (path: string) =>
      render(
        <I18nContext.Provider value={{ lang: "en", dir: dirOf("en"), t: en }}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/:lang/dashboard/*" element={<RequireRole><p>secret</p></RequireRole>} />
              <Route path="/en/login" element={<p>donor login page</p>} />
              <Route path="/en/staff/login" element={<p>staff login page</p>} />
              <Route path="/en/hospital/login" element={<p>hospital login page</p>} />
            </Routes>
          </MemoryRouter>
        </I18nContext.Provider>,
      );
    for (const path of ["/en/dashboard/staff/agents", "/en/dashboard/admin", "/en/dashboard/lab"]) {
      outer(path);
      expect(screen.getByText("staff login page"), path).toBeTruthy();
      cleanup();
    }
    for (const path of ["/en/dashboard/hospital", "/en/dashboard/hospital/requests/new"]) {
      outer(path);
      expect(screen.getByText("hospital login page"), path).toBeTruthy();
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
      const paths = navigationFor(role, en).flatMap((g) => g.items).map((e) => e.path);
      expect(paths.filter((p) => STAFF_ONLY.test(p)), role).toEqual([]);
    }
    const lab = navigationFor("lab", en).flatMap((g) => g.items).map((e) => e.path);
    expect(lab.filter((p) => /staff|admin|agents/.test(p))).toEqual([]);
  });

  it("shows the AI agents page (S-57) to staff and admin only", () => {
    const has = (role: Parameters<typeof navigationFor>[0]) => navigationFor(role, en).flatMap((g) => g.items).some((e) => e.path.endsWith("/agents"));
    expect(has("staff")).toBe(true);
    expect(has("admin")).toBe(true);
    expect(has("donor") || has("requester") || has("lab")).toBe(false);
  });
});
