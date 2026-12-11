/**
 * Provides the current language, its direction and its dictionary to the tree,
 * and keeps <html lang dir> in sync so the browser, screen readers and CSS
 * logical properties all agree on LTR/RTL.
 *
 * Each language's dictionary is its own small chunk: a visitor downloads only
 * the language they read. index.html preloads it next to the main JS (see the
 * build plugin in vite.config.ts), so it is normally ready before React needs
 * it; until then the subtree suspends (LangRoute shows nothing for that instant).
 */
import { createContext, use, useEffect, useMemo, type ReactNode } from "react";
import { dirOf, type Dir, type Lang } from "./lang";
import type { Dictionary } from "./types";

const LOADERS: Record<Lang, () => Promise<Dictionary>> = {
  en: () => import("./en").then((module) => module.en),
  ar: () => import("./ar").then((module) => module.ar),
};

const cache = new Map<Lang, Promise<Dictionary>>();

/**
 * Load (once) the dictionary of `lang`. Also used to prefetch the other
 * language when the visitor reaches for the language switch.
 * A failed download is forgotten, so the next attempt retries.
 */
export function loadDictionary(lang: Lang): Promise<Dictionary> {
  let promise = cache.get(lang);
  if (!promise) {
    const loading = LOADERS[lang]();
    promise = loading;
    // Mark the promise as settled for React's `use()`: once the dictionary is in, `use()` returns it
    // synchronously instead of suspending again (main.tsx relies on this before hydrating).
    loading.then(
      (value) => Object.assign(loading, { status: "fulfilled", value }),
      () => cache.delete(lang),
    );
    cache.set(lang, promise);
  }
  return promise;
}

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

/** Wrap a subtree in one language. LangRoute renders it from the URL's /en or /ar (inside <Suspense>). */
export function I18nProvider({ lang, children }: I18nProviderProps) {
  const t = use(loadDictionary(lang));
  const value = useMemo<I18nValue>(() => ({ lang, dir: dirOf(lang), t }), [lang, t]);

  useEffect(() => {
    const root = document.documentElement;
    root.lang = lang;
    root.dir = value.dir;
  }, [lang, value.dir]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
