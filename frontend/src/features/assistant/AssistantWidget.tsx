/**
 * Website assistant (FR-61), for visitors and donors.
 *
 * - Launcher: a pill in the bottom-end corner with a chat icon and a label ("Ask the
 *   assistant"); "back to top" sits just above it, so neither covers the other. A small
 *   tooltip appears once, on the first visit.
 * - Panel (a dialog): logo avatar, name and subtitle, a short disclaimer, a welcome message
 *   with suggested questions, answers rendered as short markdown with quick-action buttons,
 *   copy and "was this helpful?" on each answer, a typing indicator, a clear error /
 *   rate-limit message with "Try again", and "New chat". Full-screen sheet on phones.
 * - Keyboard: focus moves into the panel and stays there (focus trap), Esc closes and
 *   returns focus to the launcher; new answers are announced (aria-live).
 * - Answers come only from approved texts and public aggregate data
 *   (apps/ai_agents/assistant.py); questions about cases or personal data are refused there.
 * - The conversation is kept for the session only (sessionStorage), per language.
 */
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { pathTo, ROUTES, type RouteKey } from "@/app/paths";
import { vectors } from "@/assets/images";
import { Button, Icon } from "@/design-system";
import { useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import { assistantApi, type QuickAction } from "./api";
import { Markdown } from "./markdown";
import { loadConversation, markTipSeen, saveConversation, tipSeen, type Message } from "./session";

const MAX_LENGTH = 400;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Where a quick action goes: one of our pages, or the compatibility table on the home page. */
export function quickActionPath(lang: "en" | "ar", action: QuickAction): string | null {
  if (action === "compatibility") return `/${lang}#who-title`;
  return action in ROUTES ? pathTo(lang, action as RouteKey) : null;
}

export function AssistantWidget() {
  const { t, lang } = useI18n();
  const s = t.agents.assistant;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [showTip, setShowTip] = useState(false);
  const [messages, setMessages] = useState<Message[]>(() => loadConversation(lang));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const nextId = useRef(Math.max(0, ...messages.map((m) => m.id)) + 1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const titleId = useId();

  // A language has its own conversation (answers are written in one language).
  useEffect(() => {
    setMessages(loadConversation(lang));
  }, [lang]);
  useEffect(() => saveConversation(lang, messages), [lang, messages]);

  // The one-time tooltip, a moment after the first visit's page appears.
  useEffect(() => {
    if (tipSeen()) return undefined;
    const timer = window.setTimeout(() => setShowTip(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);
  const dismissTip = () => {
    setShowTip(false);
    markTipSeen();
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, busy]);

  const close = useCallback(() => {
    setOpen(false);
    launcherRef.current?.focus();
  }, []);

  const toggle = () => {
    dismissTip();
    setOpen((v) => !v);
  };

  const ask = async (question: string) => {
    const text = question.trim().slice(0, MAX_LENGTH);
    if (!text || busy) return;
    setDraft("");
    setMessages((m) => [...m.filter((x) => !x.failed), { id: nextId.current++, from: "you", text }]);
    setBusy(true);
    try {
      const reply = await assistantApi.ask(text, lang);
      setMessages((m) => [
        ...m,
        { id: nextId.current++, from: "bot", text: reply.answer, links: reply.links, provider: reply.provider, refused: reply.refused },
      ]);
      setAnnouncement(`${s.newAnswer}: ${reply.answer}`);
    } catch (error) {
      const limited = error instanceof ApiError && (error.status === 429 || error.code === "throttled");
      setMessages((m) => [
        ...m,
        { id: nextId.current++, from: "bot", text: limited ? s.rateLimited : s.error, failed: limited ? "rateLimited" : "error", retryOf: text },
      ]);
      setAnnouncement(limited ? s.rateLimited : s.error);
    } finally {
      setBusy(false);
    }
  };

  const retry = (message: Message) => {
    if (!message.retryOf) return;
    const question = message.retryOf;
    // Drop the failed answer and the question it answered, then ask again.
    setMessages((m) => {
      const index = m.findIndex((x) => x.id === message.id);
      return m.slice(0, Math.max(0, index - 1));
    });
    void ask(question);
  };

  const vote = (message: Message, helpful: boolean) => {
    if (message.vote) return;
    setMessages((m) => m.map((x) => (x.id === message.id ? { ...x, vote: helpful ? "up" : "down" } : x)));
    void assistantApi.feedback({ helpful, lang, provider: message.provider ?? "", refused: Boolean(message.refused) }).catch(() => undefined);
  };

  const copy = async (message: Message) => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId((id) => (id === message.id ? null : id)), 2000);
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };

  const newChat = () => {
    setMessages([]);
    setDraft("");
    inputRef.current?.focus();
  };

  const go = (action: QuickAction) => {
    const path = quickActionPath(lang, action);
    if (!path) return;
    setOpen(false);
    navigate(path);
  };

  // Focus trap + Esc.
  const onPanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };

  const iconButton = "inline-flex size-8 items-center justify-center rounded-full text-muted hover:bg-page hover:text-brand focus-visible:outline-2 focus-visible:outline-brand";

  return (
    <>
      {open && (
        <section
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={onPanelKeyDown}
          className={cn(
            "fixed inset-0 z-[60] flex flex-col overflow-hidden bg-surface",
            "sm:inset-auto sm:end-4 sm:bottom-20 sm:max-h-[min(38rem,calc(100dvh-7rem))] sm:w-[min(25rem,calc(100vw-2rem))] sm:rounded-2xl sm:border sm:border-border sm:shadow-raised",
          )}
        >
          <header className="flex items-center gap-3 bg-brand px-4 py-3 text-surface">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface">
              <img src={vectors.logoIcon} alt="" width={26} height={28} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="truncate font-bold">{s.title}</h2>
              <p className="truncate text-xs text-surface/85">{s.subtitle}</p>
            </div>
            {messages.length > 0 && (
              <button type="button" onClick={newChat} className="rounded-full px-2 py-1 text-xs font-semibold hover:bg-brand-deep focus-visible:outline-2 focus-visible:outline-surface">
                {s.newChat}
              </button>
            )}
            <button type="button" onClick={close} className="rounded-full p-1.5 hover:bg-brand-deep focus-visible:outline-2 focus-visible:outline-surface">
              <Icon name="x" size={18} />
              <span className="sr-only">{s.close}</span>
            </button>
          </header>
          <p className="flex items-center gap-2 border-b border-border bg-gold-soft px-4 py-2 text-xs font-semibold text-gold-strong">
            <Icon name="info" size={14} className="shrink-0" />
            {s.disclaimer}
          </p>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
            <div className="max-w-[90%] rounded-xl rounded-ss-sm bg-blush px-3 py-2 text-sm text-ink">{s.welcome}</div>
            {messages.length === 0 && (
              <ul className="flex flex-wrap gap-2" aria-label={s.welcome}>
                {s.suggestions.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => void ask(q)}
                      className="rounded-full border border-artery bg-surface px-3 py-1.5 text-sm font-semibold text-brand-deep hover:bg-blush focus-visible:outline-2 focus-visible:outline-brand"
                    >
                      {q}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {messages.map((m) => (
              <div key={m.id} className={cn("flex", m.from === "you" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[88%] rounded-xl px-3 py-2 text-sm",
                    m.from === "you" ? "rounded-se-sm bg-brand text-surface" : "rounded-ss-sm bg-page text-ink",
                    m.failed && "border border-danger/30 bg-danger-soft",
                  )}
                >
                  <span className="sr-only">{m.from === "you" ? s.you : s.bot}: </span>
                  {m.from === "you" ? <span dir="auto">{m.text}</span> : <div dir="auto"><Markdown text={m.text} /></div>}
                  {m.failed && (
                    <Button size="sm" variant="outline" className="mt-2" leadingIcon="refresh" onClick={() => retry(m)} disabled={busy}>
                      {s.retry}
                    </Button>
                  )}
                  {m.from === "bot" && !m.failed && m.links && m.links.length > 0 && (
                    <span className="mt-2 flex flex-wrap gap-2">
                      {m.links.map((l) =>
                        quickActionPath(lang, l.route) ? (
                          <button
                            key={l.route}
                            type="button"
                            onClick={() => go(l.route)}
                            className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-xs font-bold text-brand shadow-sm ring-1 ring-artery hover:bg-blush focus-visible:outline-2 focus-visible:outline-brand"
                          >
                            {s.links[l.route as keyof typeof s.links] ?? l.route}
                            <Icon name="arrow-right" size={12} className="rtl:rotate-180" />
                          </button>
                        ) : null,
                      )}
                    </span>
                  )}
                  {m.from === "bot" && !m.failed && (
                    <span className="mt-2 flex items-center gap-1 border-t border-border/70 pt-1.5 text-xs text-muted">
                      <button type="button" onClick={() => void copy(m)} className={iconButton} aria-label={copiedId === m.id ? s.copied : s.copy} title={s.copy}>
                        <Icon name={copiedId === m.id ? "check" : "copy"} size={14} />
                      </button>
                      <span className="ms-auto">{m.vote ? s.thanks : s.helpful}</span>
                      {(["up", "down"] as const).map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => vote(m, v === "up")}
                          disabled={Boolean(m.vote)}
                          aria-pressed={m.vote === v}
                          aria-label={v === "up" ? s.yes : s.no}
                          className={cn(iconButton, m.vote === v && "bg-blush text-brand", m.vote && m.vote !== v && "opacity-40")}
                        >
                          <Icon name={v === "up" ? "thumb-up" : "thumb-down"} size={14} />
                        </button>
                      ))}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-muted" role="status">
                <span className="flex gap-1 rounded-xl bg-page px-3 py-3" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-bounce rounded-full bg-brand motion-reduce:animate-none" style={{ animationDelay: `${i * 0.15}s` }} />
                  ))}
                </span>
                <span className="sr-only">{s.typing}</span>
              </div>
            )}
          </div>
          {/* Screen readers hear each new answer (or error) once. */}
          <p className="sr-only" aria-live="polite">{announcement}</p>

          <form onSubmit={onSubmit} className="border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="flex items-center gap-2">
              <label htmlFor={`${panelId}-q`} className="sr-only">
                {s.placeholder}
              </label>
              <input
                id={`${panelId}-q`}
                ref={inputRef}
                value={draft}
                maxLength={MAX_LENGTH}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={s.placeholder}
                className="min-w-0 flex-1 rounded-full border border-border-strong bg-surface px-4 py-2.5 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
                {s.send}
              </Button>
            </div>
          </form>
        </section>
      )}

      {showTip && !open && (
        <div role="note" className="fixed end-5 bottom-20 z-40 flex max-w-64 items-start gap-2 rounded-xl bg-ink px-3 py-2 text-sm text-cream shadow-raised">
          <span>{s.tooltip}</span>
          <button type="button" onClick={dismissTip} className="rounded-full p-0.5 hover:bg-cream/15" aria-label={s.dismissTooltip}>
            <Icon name="x" size={14} />
          </button>
        </div>
      )}

      <button
        ref={launcherRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        className={cn(
          "fixed end-5 bottom-5 z-40 flex h-12 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-surface shadow-raised",
          "transition-colors duration-200 hover:bg-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          open && "max-sm:hidden",
        )}
      >
        <Icon name={open ? "x" : "chat"} size={20} />
        <span>{open ? s.close : s.open}</span>
      </button>
    </>
  );
}
