/**
 * S-01 Home: Phase 1 placeholder hero (title, text, two calls to action).
 * Phase 2 adds the cell imagery, "Blood needed now" glass card, stats, how it
 * works, where-to-donate preview, verify-a-van band, urgent band and FAQ.
 */
import { useRoutePath } from "@/app/paths";
import { ButtonLink, Reveal } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";

export function HomePage() {
  const { t } = useI18n();
  const to = useRoutePath();
  useDocumentTitle("", t.meta.siteName);

  return (
    <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
      <Reveal className="max-w-2xl">
        <h1 className="text-4xl font-extrabold text-ink sm:text-5xl">{t.home.heroTitle}</h1>
        <p className="mt-5 text-lg text-muted">{t.home.heroText}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink to={to("donorSignup")} size="lg" trailingIcon="arrow-right">
            {t.home.becomeDonor}
          </ButtonLink>
          <ButtonLink to={to("whereToDonate")} size="lg" variant="outline" leadingIcon="map-pin">
            {t.home.whereToDonate}
          </ButtonLink>
        </div>
      </Reveal>
    </section>
  );
}
