/**
 * S-01 final call to action (lazy chunk), just before the footer: a large
 * red-gradient card with our 3D logo inside softly pulsing rings, a headline
 * with one highlighted word, and two actions: become a donor (S-03) or "I need
 * blood" (S-08, the hospital's urgent request; never a list of people).
 * Rings: CSS transform/opacity, running only once the card is on screen.
 */
import { images } from "@/assets/images";
import { useRoutePath } from "@/app/paths";
import { ButtonLink, HighlightedText, Picture, Section, sizesForHeight, useInViewOnce } from "@/design-system";
import { useI18n } from "@/i18n";

const RING_DELAYS = ["0s", "1.2s", "2.4s"] as const;

export default function FinalCta() {
  const { t } = useI18n();
  const f = t.home.finalCta;
  const to = useRoutePath();
  const [ref, shown] = useInViewOnce<HTMLDivElement>(0.3);
  return (
    <Section labelledBy="final-cta-title">
      <div
        ref={ref}
        data-active={shown}
        className="relative grid items-center gap-10 overflow-hidden rounded-lg bg-deep px-6 py-12 text-surface shadow-raised md:grid-cols-[auto_1fr] md:px-14 md:py-16"
      >
        {/* Emblem: the 3D logo in three rings that grow and fade one after another. */}
        <div aria-hidden="true" className="relative mx-auto flex size-44 items-center justify-center md:size-52">
          {RING_DELAYS.map((delay) => (
            <span
              key={delay}
              className="animate-ring absolute inset-0 rounded-full border-2 border-surface/50"
              style={{ ["--ring-delay" as string]: delay }}
            />
          ))}
          <span className="absolute inset-6 rounded-full bg-surface/12" />
          <Picture
            image={images.logoMark3d}
            alt=""
            sizes={sizesForHeight(images.logoMark3d, 112, { "(min-width: 768px)": 128 })}
            className="relative h-28 w-auto drop-shadow-2xl md:h-32"
          />
        </div>
        <div className="flex flex-col items-center gap-5 text-center md:items-start md:text-start">
          <h2 id="final-cta-title" className="text-h2 font-extrabold">
            <HighlightedText text={f.title} inverted />
          </h2>
          <p className="max-w-xl text-lead text-surface/90">{f.text}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink to={to("donorSignup")} variant="gold" size="lg" trailingIcon="arrow-right">
              {f.donate}
            </ButtonLink>
            <ButtonLink to={to("urgentRequest")} variant="outline-light" size="lg" leadingIcon="hospital">
              {f.need}
            </ButtonLink>
          </div>
        </div>
      </div>
    </Section>
  );
}
