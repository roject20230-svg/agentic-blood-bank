/**
 * Turn a form error (a ValidationCode, or a ready message from the server)
 * into display text in the current language.
 */
import type { Dictionary } from "@/i18n";

/** @returns translated text, or undefined when there is no error. */
export function errorText(t: Dictionary, error: string | undefined | null): string | undefined {
  if (!error) return undefined;
  return error in t.validation ? t.validation[error as keyof Dictionary["validation"]] : error;
}
