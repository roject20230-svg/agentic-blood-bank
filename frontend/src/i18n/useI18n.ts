/** Hook to read the current language, direction and dictionary. */
import { useContext } from "react";
import { I18nContext, type I18nValue } from "./I18nProvider";

/**
 * @returns `{ lang, dir, t }` for the nearest I18nProvider.
 * @throws if used outside a provider (a wiring bug we want to see immediately).
 */
export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n() must be used inside <I18nProvider>.");
  return value;
}
