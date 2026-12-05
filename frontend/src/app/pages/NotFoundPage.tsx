/** 404 page for unknown paths under /en or /ar. */
import { useRoutePath } from "@/app/paths";
import { ButtonLink } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { MessagePage } from "./MessagePage";

export function NotFoundPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  useDocumentTitle(t.notFound.title, t.meta.siteName);
  return (
    <MessagePage
      icon="search"
      title={t.notFound.title}
      text={t.notFound.text}
      action={
        <ButtonLink to={to("home")} trailingIcon="arrow-right">
          {t.notFound.backHome}
        </ButtonLink>
      }
    />
  );
}
