/** S-02 Can I donate?: page header, the wizard card and the medical disclaimer. */
import { Alert, Card, PageHeader, Reveal } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { EligibilityWizard } from "./EligibilityWizard";

export function EligibilityPage() {
  const { t } = useI18n();
  useDocumentTitle(t.eligibility.title, t.meta.siteName);
  return (
    <>
      <PageHeader title={t.eligibility.title} lead={t.eligibility.lead} />
      <div className="container-site py-10 md:py-14">
        <Reveal className="mx-auto flex max-w-3xl flex-col gap-6">
          <Card padding="lg" className="max-sm:p-5">
            <EligibilityWizard />
          </Card>
          <Alert tone="info">{t.eligibility.disclaimer}</Alert>
        </Reveal>
      </div>
    </>
  );
}
