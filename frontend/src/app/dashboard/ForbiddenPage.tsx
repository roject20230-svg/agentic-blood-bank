/** 403: the user is logged in but this area belongs to another role. */
import { MessagePage } from "@/app/pages/MessagePage";
import { ButtonLink } from "@/design-system";
import { useSessionUser } from "@/features/auth/session";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { ROLE_HOME, useDashPath } from "./paths";

export function ForbiddenPage() {
  const { t } = useI18n();
  const user = useSessionUser();
  const dash = useDashPath();
  useDocumentTitle(t.dashboard.forbidden.title, t.meta.siteName);
  return (
    <MessagePage
      icon="shield-check"
      title={t.dashboard.forbidden.title}
      text={t.dashboard.forbidden.text}
      action={user && <ButtonLink to={dash(ROLE_HOME[user.role])}>{t.dashboard.forbidden.action}</ButtonLink>}
    />
  );
}
