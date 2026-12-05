/**
 * Translate an API error for display. Business errors are matched by their
 * stable `code` (t.dashboard.errors); server sentences are English, so they
 * are never shown raw on an Arabic page.
 */
import type { Dictionary } from "@/i18n";
import { ApiError } from "@/lib/api";

/** @returns text in the current language, or null when there is no error. */
export function apiErrorText(t: Dictionary, error: unknown): string | null {
  if (!error) return null;
  if (!(error instanceof ApiError)) return t.errors.generic;
  if (error.code === "network_error") return t.errors.network;
  const known = t.dashboard.errors as Record<string, string>;
  if (error.code in known) return known[error.code] ?? t.errors.generic;
  if (error.code === "validation_error") {
    const first = Object.values(error.fieldErrors)[0]?.[0];
    return first && document.documentElement.lang === "en" ? first : t.dashboard.errors.validation_error;
  }
  return t.errors.generic;
}
