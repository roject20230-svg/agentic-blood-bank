/**
 * Language rules: the two supported languages, their text direction, and how
 * to move between /en/... and /ar/... while staying on the same page.
 */

/** Supported interface languages. */
export const LANGS = ["en", "ar"] as const;
export type Lang = (typeof LANGS)[number];
export type Dir = "ltr" | "rtl";

/** Arabic first: most of our users read Arabic. */
export const DEFAULT_LANG: Lang = "ar";

const STORAGE_KEY = "bb.lang";

/** Type guard for a URL segment or stored value. */
export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** Text direction of a language. */
export function dirOf(lang: Lang): Dir {
  return lang === "ar" ? "rtl" : "ltr";
}

/** The other language (the language switch has exactly two states). */
export function otherLang(lang: Lang): Lang {
  return lang === "ar" ? "en" : "ar";
}

/**
 * Same page, other language: `/en/where-to-donate?x=1#map` -> `/ar/where-to-donate?x=1#map`.
 * @param pathname - current path starting with `/<lang>`.
 * @param target - language to switch to.
 */
export function switchLangPath(pathname: string, target: Lang): string {
  const [, , ...rest] = pathname.split("/");
  const tail = rest.join("/");
  return tail ? `/${target}/${tail}` : `/${target}`;
}

/** Remember the user's choice so "/" opens their language next time. */
export function rememberLang(lang: Lang): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* storage disabled: nothing to remember */
  }
}

/** The remembered language, or the default. */
export function preferredLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage disabled */
  }
  return DEFAULT_LANG;
}
