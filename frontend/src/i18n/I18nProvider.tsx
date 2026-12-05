/**
 * Provides the current language, its direction and its dictionary to the tree,
 * and keeps <html lang dir> in sync so the browser, screen readers and CSS
 * logical properties all agree on LTR/RTL.
 */
import { createContext, useEffect, useMemo, type ReactNode } from "react";
import { ar } from "./ar";
import { en } from "./en";
import { dirOf, type Dir, type Lang } from "./lang";
import type { Dictionary } from "./types";

const DICTIONARIES: Record<Lang, Dictionary> = { en, ar };

/** What `useI18n()` returns. */
export interface I18nValue {
  lang: Lang;
  dir: Dir;
  /** The full dictionary for `lang`: `t.nav.home`. */
  t: Dictionary;
}

export const I18nContext = createContext<I18nValue | null>(null);

interface I18nProviderProps {
  lang: Lang;
  children: ReactNode;
}

/** Wrap a subtree in one language. LangRoute renders it from the URL's /en or /ar. */
export function I18nProvider({ lang, children }: I18nProviderProps) {
  const value = useMemo<I18nValue>(() => ({ lang, dir: dirOf(lang), t: DICTIONARIES[lang] }), [lang]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = value.dir;
  }, [lang, value.dir]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
