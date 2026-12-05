/**
 * Placeholder for public screens planned in Phase 2 (S-02 … S-90), so every
 * menu link already works and the router table is complete.
 */
import { useRoutePath } from "@/app/paths";
import { ButtonLink } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { MessagePage } from "./MessagePage";

export function ComingSoonPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  useDocumentTitle(t.comingSoon.title, t.meta.siteName);
  return (
    <MessagePage
      icon="clock"
      title={t.comingSoon.title}
      text={t.comingSoon.text}
      action={
        <ButtonLink to={to("home")} variant="outline" trailingIcon="arrow-right">
          {t.comingSoon.backHome}
        </ButtonLink>
      }
    />
  );
}
