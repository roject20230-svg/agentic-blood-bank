/**
 * Hidden living style guide at /en/_ui and /ar/_ui.
 * Shows every design-system component and state in the current language and
 * direction, so designers and teammates can check RTL, contrast and motion
 * in one place. Not linked from the menu and marked noindex.
 */
import { useEffect } from "react";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { AccordionSection, AlertSection, CardSection, OverlaySection, SkeletonSection } from "./sections/FeedbackSections";
import { BadgeSection, BloodGroupSection, ButtonSection, NavigationSection } from "./sections/ActionSections";
import { ChoiceSection, FieldSection } from "./sections/FormSections";
import { ColorSection, IconSection, LogoSection, TypographySection } from "./sections/FoundationSections";

export function StyleGuidePage() {
  const { t } = useI18n();
  useDocumentTitle(t.styleGuide.title, t.meta.siteName);
  useNoIndex();

  return (
    <div className="container-site py-12">
      <header className="mb-6">
        <h1 className="text-4xl font-extrabold text-ink">{t.styleGuide.title}</h1>
        <p className="mt-2 max-w-2xl text-muted">{t.styleGuide.intro}</p>
      </header>
      <ColorSection />
      <TypographySection />
      <LogoSection />
      <ButtonSection />
      <NavigationSection />
      <FieldSection />
      <ChoiceSection />
      <BadgeSection />
      <BloodGroupSection />
      <CardSection />
      <AlertSection />
      <OverlaySection />
      <AccordionSection />
      <SkeletonSection />
      <IconSection />
    </div>
  );
}

/** Ask search engines not to index this internal page while it is open. */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}
