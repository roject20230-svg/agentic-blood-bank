/**
 * Website assistant API (FR-61). One interface, two implementations:
 *   http  -> POST /api/assistant/ and /api/assistant/feedback/ (public, rate-limited)
 *   mock  -> a canned answer (VITE_USE_MOCKS)
 */
import type { Lang } from "@/i18n";
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";

/** A page of ours (route key of app/paths.ts) or "compatibility" (the home page table). */
export type QuickAction = string;

export interface AssistantAnswer {
  answer: string;
  sources: string[];
  links: { route: QuickAction }[];
  provider: string;
  /** The question asked for cases or personal data: nothing was looked up. */
  refused: boolean;
}

export interface Feedback {
  helpful: boolean;
  lang: Lang;
  provider: string;
  refused: boolean;
}

export interface AssistantApi {
  ask: (question: string, lang: Lang) => Promise<AssistantAnswer>;
  /** Anonymous 👍/👎: no question or answer text is sent. */
  feedback: (vote: Feedback) => Promise<void>;
}

const http: AssistantApi = {
  ask: (question, lang) => apiClient.post<AssistantAnswer>("/assistant/", { question, lang }, { auth: false }),
  feedback: (vote) => apiClient.post<void>("/assistant/feedback/", vote, { auth: false }),
};

const mock: AssistantApi = {
  ask: (_question, lang) =>
    mockRespond(() => ({
      answer:
        lang === "ar"
          ? "يستطيع معظم الأصحاء من سن ١٨ إلى ٦٠ عامًا الذين لا يقل وزنهم عن ٥٠ كجم التبرع. (إجابة تجريبية)"
          : "Most healthy people aged 18 to 60 who weigh at least 50 kg can donate. (demo answer)",
      sources: [],
      links: [{ route: "eligibility" }],
      provider: "template",
      refused: false,
    })),
  feedback: () => mockRespond(() => undefined, 100),
};

export const assistantApi: AssistantApi = env.useMocks ? mock : http;
