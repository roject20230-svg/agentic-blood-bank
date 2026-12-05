/**
 * Shown when a page crashes or its code chunk fails to download (e.g. right
 * after a new deploy). Offers a reload, which fixes both cases.
 */
import { useEffect } from "react";
import { useRouteError } from "react-router-dom";
import { Button } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { MessagePage } from "./MessagePage";

export function RouteErrorPage() {
  const { t } = useI18n();
  const error = useRouteError();
  useDocumentTitle(t.errors.title, t.meta.siteName);
  useEffect(() => {
    console.error(error); // visible in the browser console for debugging
  }, [error]);
  return (
    <MessagePage
      icon="alert-triangle"
      title={t.errors.title}
      text={t.errors.text}
      action={<Button onClick={() => window.location.reload()}>{t.errors.reload}</Button>}
    />
  );
}
