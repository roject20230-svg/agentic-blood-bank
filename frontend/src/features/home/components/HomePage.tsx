/**
 * S-01 Home: hero (quick start), stats, how it works, who can donate (+ quiz),
 * blood group compatibility, places preview, verify-a-van, urgent band, FAQ,
 * final call to action.
 *
 * Performance: the hero and stats render with the page. The newer interactive
 * sections are separate chunks that load only when the visitor scrolls near
 * them (LazySection), so they never weigh on the first paint.
 */
import { lazy } from "react";
import { LazySection, PulseLine } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { FaqSection } from "./FaqSection";
import { Hero } from "./Hero";
import { PlacesPreview } from "./PlacesPreview";
import { StatsBand } from "./StatsBand";
import { UrgentBand } from "./UrgentBand";
import { VerifyVanBand } from "./VerifyVanBand";

const HowItWorks = lazy(() => import("./HowItWorks"));
const WhoCanDonate = lazy(() => import("./WhoCanDonate"));
const CompatibilitySection = lazy(() => import("../compat/CompatibilitySection"));
const FinalCta = lazy(() => import("./FinalCta"));

export function HomePage() {
  const { t } = useI18n();
  useDocumentTitle("", t.meta.siteName);
  return (
    <>
      <Hero />
      <StatsBand />
      <LazySection component={HowItWorks} placeholderClassName="min-h-[44rem] lg:min-h-[32rem]" />
      <LazySection component={WhoCanDonate} placeholderClassName="min-h-[56rem] lg:min-h-[36rem]" />
      {/* Subtle ECG divider between two sections. */}
      <div className="container-site py-2">
        <PulseLine fadeEdges className="text-artery" />
      </div>
      <LazySection component={CompatibilitySection} placeholderClassName="min-h-[44rem] lg:min-h-[30rem]" />
      <PlacesPreview />
      <VerifyVanBand />
      <UrgentBand />
      <FaqSection />
      <LazySection component={FinalCta} placeholderClassName="min-h-[34rem] md:min-h-[24rem]" />
    </>
  );
}
