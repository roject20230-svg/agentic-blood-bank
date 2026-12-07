/**
 * Website assistant API (FR-61). One interface, two implementations:
 *   http  -> POST /api/assistant/ (public, rate-limited)
 *   mock  -> a canned answer (VITE_USE_MOCKS)
 */
import type { RouteKey } from "@/app/paths";
import type { Lang } from "@/i18n";
import { apiClient } from "@/lib/api";
import { env } from "@/lib/env";
import { mockRespond } from "@/lib/mock";

export interface AssistantAnswer {
  answer: string;
  sources: string[];
  links: { route: RouteKey }[];
  provider: string;
}

export interface AssistantApi {
  ask: (question: string, lang: Lang) => Promise<AssistantAnswer>;
}

const http: AssistantApi = {
  ask: (question, lang) => apiClient.post<AssistantAnswer>("/assistant/", { question, lang }, { auth: false }),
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
    })),
};

export const assistantApi: AssistantApi = env.useMocks ? mock : http;
