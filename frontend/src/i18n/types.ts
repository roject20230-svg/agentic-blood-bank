/**
 * Dictionary typing: English is the reference shape, and Arabic must have
 * exactly the same keys (TypeScript fails the build if one is missing).
 */
import type { en } from "./en";
import type { Lang } from "./lang";

/** Same nested keys as T, every leaf widened to `string` (lists become string lists). */
export type DeepStrings<T> = T extends string
  ? string
  : T extends readonly (infer U)[]
    ? readonly DeepStrings<U>[]
    : { readonly [K in keyof T]: DeepStrings<T[K]> };

/** The full set of UI strings for one language. */
export type Dictionary = DeepStrings<typeof en>;

/** Text stored in both languages (mock/API data such as place names). */
export type Localized = Readonly<Record<Lang, string>>;
