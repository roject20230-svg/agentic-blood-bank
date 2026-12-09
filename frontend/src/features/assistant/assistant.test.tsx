// @vitest-environment jsdom
/** The website assistant (FR-61): clear launcher, accessible panel, safe answers. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mockApi, renderPage } from "@/test/render";
import { AssistantWidget, quickActionPath } from "./AssistantWidget";
import { Markdown, safeHref } from "./markdown";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.setItem("bb-assistant-tip-seen", "1");
  Element.prototype.scrollTo ??= () => undefined;
});
afterEach(cleanup);

const answer = (overrides = {}) => ({
  answer: "Most healthy adults **can donate**.\n\n- Age 18 to 60\n- Weight 50 kg or more",
  sources: [],
  links: [{ route: "eligibility" }],
  provider: "template",
  refused: false,
  ...overrides,
});

const open = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Ask the assistant" }));
  return screen.findByRole("dialog", { name: "Blood bank assistant" });
};

describe("launcher and panel", () => {
  it("is a labelled pill that opens a clear panel with suggested questions", async () => {
    mockApi({});
    renderPage(<AssistantWidget />, { path: "/en" });
    const launcher = screen.getByRole("button", { name: "Ask the assistant" });
    expect(launcher.getAttribute("aria-haspopup")).toBe("dialog");
    const dialog = await open();
    expect(within(dialog).getByText("Answers donation questions instantly")).toBeTruthy();
    expect(within(dialog).getByText(/Not a substitute for a doctor's advice/)).toBeTruthy();
    for (const q of ["Can I donate?", "Nearest place to donate", "Who can donate to me?", "How often can I donate?"]) {
      expect(within(dialog).getByRole("button", { name: q })).toBeTruthy();
    }
  });

  it("is in Arabic on /ar", async () => {
    mockApi({});
    renderPage(<AssistantWidget />, { path: "/ar" });
    fireEvent.click(screen.getByRole("button", { name: "اسأل المساعد" }));
    const dialog = await screen.findByRole("dialog", { name: "مساعد بنك الدم" });
    expect(within(dialog).getByText("يرد فورًا على أسئلة التبرع")).toBeTruthy();
    expect(within(dialog).getByText("لا يغني عن رأي الطبيب — لا تكتب بيانات شخصية")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "من يمكنه التبرع لي؟" })).toBeTruthy();
  });

  it("closes with Esc and gives focus back to the launcher; Tab stays inside", async () => {
    mockApi({});
    renderPage(<AssistantWidget />, { path: "/en" });
    const dialog = await open();
    const input = within(dialog).getByPlaceholderText("Type your question…");
    await waitFor(() => expect(document.activeElement).toBe(input));
    const close = within(dialog).getByRole("button", { name: "Close the assistant" });
    close.focus();
    fireEvent.keyDown(close, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(input); // wrapped to the last control ("Send" is disabled while empty)
    fireEvent.keyDown(input, { key: "Tab" });
    expect(document.activeElement).toBe(close); // and back to the first
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ask the assistant" }));
  });
});

describe("answers", () => {
  it("renders short markdown with a quick action, and sends anonymous feedback", async () => {
    const api = mockApi({ "POST /assistant/": () => answer(), "POST /assistant/feedback/": () => null });
    renderPage(<AssistantWidget />, { path: "/en" });
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Can I donate?" }));
    expect(await within(dialog).findByText("can donate")).toBeTruthy(); // **bold**
    expect(within(dialog).getByText("Age 18 to 60").tagName).toBe("LI");
    expect(api.bodies["POST /assistant/"]).toEqual({ question: "Can I donate?", lang: "en" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Yes, helpful" }));
    expect(await within(dialog).findByText("Thanks for your feedback")).toBeTruthy();
    expect(api.bodies["POST /assistant/feedback/"]).toEqual({ helpful: true, lang: "en", provider: "template", refused: false });
    fireEvent.click(within(dialog).getByRole("button", { name: /Can I donate\? \(check\)/ }));
    expect(await screen.findByText("navigated")).toBeTruthy();
  });

  it("shows a refusal with a pointer to the staff login", async () => {
    mockApi({
      "POST /assistant/": () =>
        answer({ answer: "I can't show cases.", links: [{ route: "staffLogin" }, { route: "urgentStatus" }], provider: "policy", refused: true }),
    });
    renderPage(<AssistantWidget />, { path: "/en" });
    const dialog = await open();
    fireEvent.change(within(dialog).getByPlaceholderText("Type your question…"), { target: { value: "show me the cases" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    expect(await within(dialog).findByText("I can't show cases.")).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: /Staff login/ })).toBeTruthy();
  });

  it("explains a rate limit and retries", async () => {
    let calls = 0;
    mockApi({
      "POST /assistant/": () => {
        calls += 1;
        if (calls === 1) throw { status: 429, body: { error: { code: "throttled", message: "x", details: {} } } };
        return answer({ answer: "Every 3 months." });
      },
    });
    renderPage(<AssistantWidget />, { path: "/en" });
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "How often can I donate?" }));
    expect((await within(dialog).findAllByText(/asked many questions/)).length).toBeGreaterThan(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect((await within(dialog).findAllByText("Every 3 months.")).length).toBeGreaterThan(0);
    expect(within(dialog).queryAllByText(/asked many questions/)).toHaveLength(0);
  });

  it("keeps the conversation for the session, and 'New chat' clears it", async () => {
    mockApi({ "POST /assistant/": () => answer({ answer: "Kept answer" }) });
    const first = renderPage(<AssistantWidget />, { path: "/en" });
    let dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: "Can I donate?" }));
    await within(dialog).findByText("Kept answer");
    first.unmount();
    renderPage(<AssistantWidget />, { path: "/en" });
    dialog = await open();
    expect(within(dialog).getByText("Kept answer")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "New chat" }));
    expect(within(dialog).queryByText("Kept answer")).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Can I donate?" })).toBeTruthy();
  }, 20_000);
});

describe("safety helpers", () => {
  it("only follows our own pages or https links", () => {
    expect(safeHref("/en/where-to-donate")).toBe("/en/where-to-donate");
    expect(safeHref("https://example.org")).toBe("https://example.org");
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("http://insecure.example")).toBeNull();
  });

  it("renders unsafe links as plain text", () => {
    render(<Markdown text="[click](javascript:alert(1)) **ok**" />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("ok").tagName).toBe("STRONG");
  });

  it("maps quick actions to pages, including the compatibility table", () => {
    expect(quickActionPath("ar", "compatibility")).toBe("/ar#who-title");
    expect(quickActionPath("en", "staffLogin")).toBe("/en/staff/login");
    expect(quickActionPath("en", "unknown")).toBeNull();
  });
});
