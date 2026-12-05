/**
 * Dictionary typing: English is the reference shape, and Arabic must have
 * exactly the same keys (TypeScript fails the build if one is missing).
 */
import type { en } from "./en";

/** Same nested keys as T, every leaf widened to `string`. */
export type DeepStrings<T> = { readonly [K in keyof T]: T[K] extends string ? string : DeepStrings<T[K]> };

/** The full set of UI strings for one language. */
export type Dictionary = DeepStrings<typeof en>;
