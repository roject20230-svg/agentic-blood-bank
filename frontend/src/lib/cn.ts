/**
 * Class-name joiner: drops falsy values so conditional classes read cleanly.
 * Tiny on purpose (no clsx/tailwind-merge dependency); components avoid
 * conflicting classes by design instead of merging them at runtime.
 */

/** A class value: a string, or a falsy value that is skipped. */
export type ClassValue = string | false | null | undefined | 0;

/**
 * Join class names.
 * @param values - class strings or falsy values (e.g. `isActive && "font-bold"`).
 * @returns a single space-separated class string.
 */
export function cn(...values: ClassValue[]): string {
  return values.filter(Boolean).join(" ");
}
