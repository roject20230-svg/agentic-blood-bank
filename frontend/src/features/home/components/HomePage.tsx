/** S-01 Home: hero, stats, how it works, places preview, verify-a-van, urgent band, FAQ. */
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { FaqSection } from "./FaqSection";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { PlacesPreview } from "./PlacesPreview";
import { StatsBand } from "./StatsBand";
import { UrgentBand } from "./UrgentBand";
import { VerifyVanBand } from "./VerifyVanBand";

export function HomePage() {
  const { t } = useI18n();
  useDocumentTitle("", t.meta.siteName);
  return (
    <>
      <Hero />
      <StatsBand />
      <HowItWorks />
      <PlacesPreview />
      <VerifyVanBand />
      <UrgentBand />
      <FaqSection />
    </>
  );
}
