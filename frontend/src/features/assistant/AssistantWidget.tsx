/**
 * Website assistant (FR-61): a floating chat button in the bottom-start corner
 * (left in English, right in Arabic; "back to top" uses the other corner).
 * Answers come from approved texts + live public data (apps/ai_agents/assistant.py).
 * Conversation lives in memory only: nothing is stored in the browser or on the server.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { pathTo } from "@/app/paths";
import { Button, Icon, Spinner } from "@/design-system";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { assistantApi, type AssistantAnswer } from "./api";

interface Message {
  id: number;
  from: "you" | "bot";
  text: string;
  links?: AssistantAnswer["links"];
}

const MAX_LENGTH = 400;

export function AssistantWidget() {
  const { t, lang } = useI18n();
  const s = t.agents.assistant;
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [messages, busy]);

  // A new language starts a new conversation (answers are written in one language).
  useEffect(() => setMessages([]), [lang]);

  const ask = async (question: string) => {
    const text = question.trim().slice(0, MAX_LENGTH);
    if (!text || busy) return;
    setDraft("");
    setMessages((m) => [...m, { id: nextId.current++, from: "you", text }]);
    setBusy(true);
    try {
      const reply = await assistantApi.ask(text, lang);
      setMessages((m) => [...m, { id: nextId.current++, from: "bot", text: reply.answer, links: reply.links }]);
    } catch {
      setMessages((m) => [...m, { id: nextId.current++, from: "bot", text: s.error }]);
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask(draft);
  };

  return (
    <>
      {open && (
        <section
          id={panelId}
          role="dialog"
          aria-label={s.title}
          className="fixed start-4 bottom-20 z-50 flex max-h-[min(36rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-raised"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          <header className="flex items-center justify-between gap-2 bg-brand px-4 py-3 text-surface">
            <p className="flex items-center gap-2 font-semibold">
              <Icon name="drop" size={18} />
              {s.title}
            </p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-brand-deep">
              <Icon name="x" size={18} />
              <span className="sr-only">{s.close}</span>
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3" aria-live="polite">
            <p className="rounded-xl bg-blush px-3 py-2 text-sm text-ink">{s.intro}</p>
            {messages.length === 0 && (
              <ul className="flex flex-wrap gap-2">
                {s.suggestions.map((q) => (
                  <li key={q}>
                    <button
                      type="button"
                      onClick={() => void ask(q)}
                      className="rounded-full border border-artery px-3 py-1 text-sm text-brand-deep hover:bg-blush"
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
                    "max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-line",
                    m.from === "you" ? "bg-brand text-surface" : "bg-page text-ink",
                  )}
                >
                  <span className="sr-only">{m.from === "you" ? s.you : s.bot}: </span>
                  <span dir="auto">{m.text}</span>
                  {m.links && m.links.length > 0 && (
                    <span className="mt-2 flex flex-wrap gap-2">
                      {m.links.map((l) => (
                        <Link
                          key={l.route}
                          to={pathTo(lang, l.route)}
                          onClick={() => setOpen(false)}
                          className="font-semibold text-brand underline underline-offset-4"
                        >
                          {s.links[l.route as keyof typeof s.links] ?? l.route}
                        </Link>
                      ))}
                    </span>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <p className="flex items-center gap-2 text-sm text-muted">
                <Spinner size={16} /> {s.thinking}
              </p>
            )}
          </div>

          <form onSubmit={onSubmit} className="border-t border-border p-3">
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
                className="min-w-0 flex-1 rounded-full border border-border-strong bg-surface px-4 py-2 text-sm text-ink focus:border-brand focus:outline-none"
              />
              <Button type="submit" size="sm" disabled={busy || !draft.trim()}>
                {s.send}
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted">{s.privacy}</p>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="fixed start-5 bottom-5 z-40 flex h-12 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-surface shadow-raised transition-colors duration-200 hover:bg-brand-deep"
      >
        <Icon name={open ? "x" : "info"} size={20} />
        <span className="hidden sm:inline">{open ? s.close : s.open}</span>
        <span className="sr-only sm:hidden">{open ? s.close : s.open}</span>
      </button>
    </>
  );
}
