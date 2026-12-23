/**
 * S-01 hero (Figma 1440 frame): 88/104px vertical padding, min-height 700,
 * two columns 48px apart. Start: eyebrow, H1, lead, calls to action, trust
 * chips. End: red blood cells (3D on capable devices, see hero3d/) on a soft
 * pink radial glow, with the glass quick-start card ON the cells and a
 * hand-drawn "Start here" arrow pointing at it. On phones the card flows under
 * the image so nothing covers the picture.
 */
import { Fragment } from "react";
import { useRoutePath } from "@/app/paths";
import { ButtonLink, FloatingDecor, Icon, Section, type IconName } from "@/design-system";
import { useI18n } from "@/i18n";
import { HeroCells } from "./hero3d/HeroCells";
import { QuickStartCard } from "./QuickStartCard";

const TRUST: readonly { icon: IconName; key: "free" | "official" | "everywhere" }[] = [
  { icon: "heart", key: "free" },
  { icon: "shield-check", key: "official" },
  { icon: "map-pin", key: "everywhere" },
];

/** Hand-drawn label + curved arrow pointing down at the quick-start card (wide screens only). */
function StartHere({ label }: { label: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute -top-16 -start-28 hidden items-end gap-1 lg:flex">
      <span className="-rotate-6 rounded-full bg-surface/90 px-3 py-0.5 text-lg font-extrabold text-brand-deep shadow-card">{label}</span>
      <svg width="64" height="56" viewBox="0 0 64 56" fill="none" className="text-brand rtl:-scale-x-100">
        <path
          d="M4 6C22 4 42 12 48 30c2 6 2 12 1 18"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path d="M41 42l8 8 7-10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/**
 * Cards enter after the text. CSS animation (not motion) because the hero is
 * above the fold: content must paint immediately, not after animation code loads.
 */
const enterDelay = (ms: number) => ({ ["--enter-delay" as string]: `${ms}ms` });

/** Milliseconds between two headline words, and when the first word starts. */
const WORD_STEP = 70;
const WORDS_START = 80;

/** When the last headline word has started (the lead and buttons follow it). */
const afterWords = (text: string) => WORDS_START + text.split(" ").length * WORD_STEP;

/**
 * The headline, word by word: each word rises softly into place (CSS, so it
 * runs from first paint). The words stay plain text separated by real spaces,
 * so screen readers, search engines and copy-paste get the sentence once.
 */
function HeroTitle({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <h1 className="text-h1 font-extrabold text-ink">
      {words.map((word, index) => (
        <Fragment key={index}>
          <span className="animate-word" style={enterDelay(WORDS_START + index * WORD_STEP)}>
            {word}
          </span>
          {index < words.length - 1 && " "}
        </Fragment>
      ))}
    </h1>
  );
}

export function Hero() {
  const { t } = useI18n();
  const to = useRoutePath();
  return (
    <Section
      tone="hero"
      spacing="none"
      className="flex items-center pt-12 pb-16 md:pt-22 md:pb-26 lg:min-h-[700px]"
      containerClassName="grid grid-cols-1 items-center gap-12 lg:grid-cols-2"
      decor={
        // Two-column layouts only: in one column the cells would sit on the headline.
        <FloatingDecor
          visibleFrom="lg"
          items={[
            { image: "bloodCell", size: 44, top: "9%", start: "44%", duration: 11, opacity: 0.55 },
            { image: "bloodCell", size: 28, top: "80%", start: "5%", duration: 13, delay: 2, opacity: 0.35 },
            { image: "bloodCell", size: 34, top: "84%", start: "47%", duration: 10, delay: 1, opacity: 0.45 },
          ]}
        />
      }
    >
      <div className="flex flex-col items-start gap-6">
        <p className="animate-enter inline-flex items-center gap-2 rounded-full border border-artery bg-surface/70 px-3 py-1 text-sm font-semibold text-brand-deep">
          <Icon name="shield-check" size={16} className="text-brand" />
          {t.home.eyebrow}
        </p>
        <HeroTitle text={t.home.heroTitle} />
        <p className="animate-enter max-w-xl text-lead text-muted" style={enterDelay(afterWords(t.home.heroTitle))}>
          {t.home.heroText}
        </p>
        {/* Buttons and trust points fade in after the headline. */}
        <div className="animate-enter flex flex-wrap gap-3" style={enterDelay(afterWords(t.home.heroTitle) + 120)}>
          <ButtonLink to={to("donorSignup")} size="lg" trailingIcon="arrow-right">
            {t.home.primaryCta}
          </ButtonLink>
          <ButtonLink to={to("eligibility")} size="lg" variant="outline">
            {t.home.secondaryCta}
          </ButtonLink>
        </div>
        {/* Trust chips. */}
        <ul className="animate-enter flex flex-wrap gap-2 pt-1" style={enterDelay(afterWords(t.home.heroTitle) + 220)}>
          {TRUST.map((item) => (
            <li
              key={item.key}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface/80 px-3 py-1.5 text-sm font-semibold text-ink"
            >
              <Icon name={item.icon} size={16} className="text-brand" />
              {t.home.trust[item.key]}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative mx-auto flex w-full max-w-[34rem] flex-col items-center gap-4 sm:block sm:aspect-square">
        <div aria-hidden="true" className="absolute inset-[4%] rounded-full bg-glow max-sm:hidden" />
        {/* No entrance fade here: on phones this image is the LCP element (preloaded in index.html). */}
        <div className="relative z-0 flex justify-center sm:absolute sm:inset-0">
          <HeroCells alt={t.home.heroImageAlt} />
        </div>
        <div className="animate-enter relative z-10 w-full sm:absolute sm:end-0 sm:bottom-[3%] sm:w-auto" style={enterDelay(250)}>
          <StartHere label={t.home.quickStart.startHere} />
          <QuickStartCard />
        </div>
      </div>
    </Section>
  );
}
