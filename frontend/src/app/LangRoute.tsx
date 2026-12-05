/**
 * LangRoute: the `/:lang` segment of every URL.
 * - `/en/...` and `/ar/...` render the app in that language (and direction).
 * - Anything else (e.g. `/donate`) is redirected to the preferred language,
 *   keeping the rest of the path: `/donate` -> `/ar/donate`.
 * Toasts live here because they need the language for their labels.
 * The language's dictionary loads as its own chunk (preloaded by index.html);
 * <Suspense> covers the brief moment before it is ready. Route changes run as
 * transitions, so switching language keeps the old page until the new text is in.
 */
import { Suspense, useEffect } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";
import { ToastProvider } from "@/design-system";
import { I18nProvider, isLang, preferredLang, rememberLang, type Lang } from "@/i18n";

/** Validates the language segment, then provides i18n to the subtree. */
export function LangRoute() {
  const { lang } = useParams();
  const location = useLocation();
  if (!isLang(lang)) {
    const target = `/${preferredLang()}${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={target} replace />;
  }
  return <LanguageScope lang={lang} />;
}

function LanguageScope({ lang }: { lang: Lang }) {
  useEffect(() => rememberLang(lang), [lang]);
  return (
    <Suspense fallback={null}>
      <I18nProvider lang={lang}>
        <ToastProvider>
          <Outlet />
        </ToastProvider>
      </I18nProvider>
    </Suspense>
  );
}

/** `/` -> `/ar` or `/en`, whichever the user chose last (Arabic by default). */
export function RootRedirect() {
  return <Navigate to={`/${preferredLang()}`} replace />;
}
