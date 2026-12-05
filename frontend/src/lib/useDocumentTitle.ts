/**
 * Sets the browser tab title for the current page (screen readers announce it
 * on navigation, so every page should call this).
 */
import { useEffect } from "react";

/**
 * @param title - page-specific title; the site name is appended after a separator.
 * @param siteName - the site name in the current language.
 */
export function useDocumentTitle(title: string, siteName: string): void {
  useEffect(() => {
    document.title = title ? `${title} · ${siteName}` : siteName;
  }, [title, siteName]);
}
