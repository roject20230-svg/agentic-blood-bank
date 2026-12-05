/** Role dashboards still to build in Phase 4 show this until their step is done. */
import { MessagePage } from "@/app/pages/MessagePage";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

export function PlaceholderPage() {
  const { t } = useI18n();
  useDocumentTitle(t.dashboard.placeholder.title, t.meta.siteName);
  return <MessagePage icon="clock" title={t.dashboard.placeholder.title} text={t.dashboard.placeholder.text} action={null} />;
}
