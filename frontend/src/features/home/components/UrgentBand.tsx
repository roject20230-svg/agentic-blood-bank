/** S-01 urgent band: deep red gradient, the 3D drop (with a soft heartbeat), and links to S-08 / S-09. */
import { images } from "@/assets/images";
import { useRoutePath } from "@/app/paths";
import { ButtonLink, Picture, Reveal, Section, sizesForHeight } from "@/design-system";
import { useI18n } from "@/i18n";

export function UrgentBand() {
  const { t } = useI18n();
  const to = useRoutePath();
  return (
    <Section tone="deep" labelledBy="urgent-title" containerClassName="flex flex-col items-center gap-10 md:flex-row md:justify-between">
      <Reveal className="flex max-w-2xl flex-col gap-4">
        <h2 id="urgent-title" className="text-h2 font-bold text-surface">
          {t.home.urgent.title}
        </h2>
        <p className="text-lead text-surface/90">{t.home.urgent.text}</p>
        <div className="mt-2 flex flex-wrap gap-3">
          <ButtonLink to={to("urgentRequest")} variant="gold" size="lg" leadingIcon="drop">
            {t.home.urgent.cta}
          </ButtonLink>
          <ButtonLink
            to={to("urgentStatus")}
            size="lg"
            variant="outline-light"
          >
            {t.home.urgent.track}
          </ButtonLink>
        </div>
      </Reveal>
      <div className="flex size-56 shrink-0 items-center justify-center rounded-full bg-surface/10 md:size-64" aria-hidden="true">
        {/* Gentle heartbeat (CSS, transform only; off for reduced motion). */}
        <span className="animate-heartbeat">
          <Picture
            image={images.bloodDrop3d}
            alt=""
            sizes={sizesForHeight(images.bloodDrop3d, 192, { "(min-width: 768px)": 224 })}
            className="h-48 w-auto drop-shadow-2xl md:h-56"
          />
        </span>
      </div>
    </Section>
  );
}
