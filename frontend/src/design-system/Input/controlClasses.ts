/**
 * Shared look of text-like controls (input, textarea, select): border,
 * focus ring, invalid and disabled states. Invalid state is driven by
 * `aria-invalid`, so styling and accessibility can never disagree.
 */
export const CONTROL_CLASSES =
  "w-full rounded-sm border border-border bg-surface px-3 text-base text-ink placeholder:text-muted " +
  "transition-colors duration-150 ease-out hover:border-border-strong " +
  "focus:border-brand focus:outline-2 focus:outline-offset-0 focus:outline-brand/30 " +
  "aria-invalid:border-danger aria-invalid:focus:outline-danger/30 " +
  "disabled:cursor-not-allowed disabled:bg-page disabled:text-muted";
