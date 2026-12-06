/** Title row of every dashboard screen: H1, optional lead and actions on the end side. */
import type { ReactNode } from "react";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useI18n } from "@/i18n";

interface PageHeadingProps {
  title: string;
  lead?: string;
  actions?: ReactNode;
}

export function PageHeading({ title, lead, actions }: PageHeadingProps) {
  const { t } = useI18n();
  useDocumentTitle(title, t.meta.siteName);
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="text-h3 font-semibold text-ink">{title}</h1>
        {lead && <p className="mt-1 text-muted">{lead}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}
