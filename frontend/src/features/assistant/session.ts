/**
 * The conversation lives for the browser session only (sessionStorage, per language):
 * it survives page changes, and disappears when the tab closes or "New chat" is pressed.
 * The first-visit tooltip is remembered in localStorage (one flag, no personal data).
 */
import type { Lang } from "@/i18n";
import type { AssistantAnswer } from "./api";

export interface Message {
  id: number;
  from: "you" | "bot";
  text: string;
  links?: AssistantAnswer["links"];
  provider?: string;
  refused?: boolean;
  /** The bot failed (network / rate limit): show the retry button for `retryOf`. */
  failed?: "error" | "rateLimited";
  retryOf?: string;
  vote?: "up" | "down";
}

const key = (lang: Lang) => `bb-assistant-${lang}`;
const TIP_KEY = "bb-assistant-tip-seen";
const MAX_MESSAGES = 40;

export function loadConversation(lang: Lang): Message[] {
  try {
    const raw = sessionStorage.getItem(key(lang));
    return raw ? (JSON.parse(raw) as Message[]) : [];
  } catch {
    return [];
  }
}

export function saveConversation(lang: Lang, messages: readonly Message[]): void {
  try {
    if (messages.length === 0) sessionStorage.removeItem(key(lang));
    else sessionStorage.setItem(key(lang), JSON.stringify(messages.slice(-MAX_MESSAGES)));
  } catch {
    /* storage full or blocked: the chat still works for this page */
  }
}

export function tipSeen(): boolean {
  try {
    return localStorage.getItem(TIP_KEY) === "1";
  } catch {
    return true;
  }
}

export function markTipSeen(): void {
  try {
    localStorage.setItem(TIP_KEY, "1");
  } catch {
    /* ignore */
  }
}
