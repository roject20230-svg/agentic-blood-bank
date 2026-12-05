/**
 * S-01 hero (Figma 1440 frame): 88/104px vertical padding, min-height 700,
 * two columns 48px apart. Start: eyebrow, H1, lead, calls to action, trust
 * points. End: the red-cell cluster on a soft pink radial glow, with two glass
 * cards ON the image ("Blood needed now", hospital emergency). On phones the
 * cards flow under the image so nothing covers the picture.
 */
import { images } from "@/assets/images";
import { useRoutePath } from "@/app/paths";
import {
  BloodGroupTag,
  ButtonLink,
  Card,
  FloatingDecor,
  Icon,
  Picture,
  Section,
  Skeleton,
  type IconName,
} from "@/design-system";
import { useI18n } from "@/i18n";
import { useBloodNeeds } from "../hooks/useHomeData";

const TRUST: readonly { icon: IconName; key: "tested" | "official" | "messages" }[] = [
  { icon: "shield-check", key: "tested" },
  { icon: "truck", key: "official" },
  { icon: "heart", key: "messages" },
];

/**
 * Cards enter after the text. CSS animation (not motion) because the hero is
 * above the fold: content must paint immediately, not after animation code loads.
 */
const enterDelay = (ms: number) => ({ ["--enter-delay" as string]: `${ms}ms` });

function NeedCard() {
  const { t } = useI18n();
  const to = useRoutePath();
  const needs = useBloodNeeds();
  return (
    <Card variant="glass" padding="sm" className="w-full sm:w-64">
      <div className="flex items-center gap-2 text-brand">
        <span className="relative flex size-2.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex size-2.5 rounded-full bg-brand" />
        </span>
        <h2 className="text-base font-bold text-ink">{t.home.needCard.title}</h2>
      </div>
      <p className="mt-1 text-sm text-muted">{t.home.needCard.text}</p>
      <div className="mt-3 flex min-h-9 flex-wrap gap-2" aria-busy={needs.isPending}>
        {needs.isPending
          ? [0, 1, 2].map((key) => <Skeleton key={key} className="h-9 w-12" />)
          : needs.data?.map((need) => <BloodGroupTag key={need.group} group={need.group} status={need.status} variant={need.status === "critical" ? "solid" : "soft"} />)}
      </div>
      <ButtonLink to={to("whereToDonate")} variant="ghost" size="sm" trailingIcon="arrow-right" className="-ms-3 mt-2">
        {t.home.needCard.cta}
      </ButtonLink>
    </Card>
  );
}

function UrgentCard() {
  const { t } = useI18n();
  const to = useRoutePath();
  return (
    <Card variant="glass" padding="sm" className="w-full sm:w-68">
      <div className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-blush text-brand">
          <Icon name="hospital" size={18} />
        </span>
        <h2 className="text-base font-bold text-ink">{t.home.urgentCard.title}</h2>
      </div>
      <p className="mt-2 text-sm text-muted">{t.home.urgentCard.text}</p>
      <ButtonLink to={to("urgentRequest")} size="sm" className="mt-3" leadingIcon="drop">
        {t.home.urgentCard.cta}
      </ButtonLink>
    </Card>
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
      containerClassName="grid items-center gap-12 lg:grid-cols-2"
      decor={
        <FloatingDecor
          items={[
            { image: "bloodCell", size: 44, top: "9%", start: "44%", duration: 11, opacity: 0.55 },
            { image: "bloodCell", size: 28, top: "80%", start: "5%", duration: 13, delay: 2, opacity: 0.35, blur: true },
            { image: "bloodCell", size: 34, top: "84%", start: "47%", duration: 10, delay: 1, opacity: 0.45 },
          ]}
        />
      }
    >
      <div className="animate-enter flex flex-col items-start gap-6">
        <p className="inline-flex items-center gap-2 rounded-full border border-artery bg-surface/70 px-3 py-1 text-sm font-semibold text-brand-deep">
          <Icon name="shield-check" size={16} className="text-brand" />
          {t.home.eyebrow}
        </p>
        <h1 className="text-h1 font-extrabold text-ink">{t.home.heroTitle}</h1>
        <p className="max-w-xl text-lead text-muted">{t.home.heroText}</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink to={to("donorSignup")} size="lg" trailingIcon="arrow-right">
            {t.home.primaryCta}
          </ButtonLink>
          <ButtonLink to={to("eligibility")} size="lg" variant="outline">
            {t.home.secondaryCta}
          </ButtonLink>
        </div>
        <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-sm font-semibold text-ink">
          {TRUST.map((item) => (
            <li key={item.key} className="flex items-center gap-2">
              <Icon name={item.icon} size={18} className="text-brand" />
              {t.home.trust[item.key]}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative mx-auto flex w-full max-w-[34rem] flex-col items-center gap-4 sm:block sm:aspect-square">
        <div aria-hidden="true" className="absolute inset-[4%] rounded-full bg-glow max-sm:hidden" />
        <div className="animate-enter relative z-0 flex justify-center sm:absolute sm:inset-0 sm:items-center">
          <Picture
            image={images.cellCluster}
            alt={t.home.heroImageAlt}
            sizes="(min-width: 640px) 291px, 240px"
            priority
            className="w-60 drop-shadow-2xl sm:w-[62%] sm:max-w-[291px]"
            wrapperClassName="contents"
          />
        </div>
        <div className="animate-enter relative z-10 w-full sm:absolute sm:start-0 sm:top-[6%] sm:w-auto" style={enterDelay(200)}>
          <NeedCard />
        </div>
        <div className="animate-enter relative z-10 w-full sm:absolute sm:end-0 sm:bottom-[6%] sm:w-auto" style={enterDelay(350)}>
          <UrgentCard />
        </div>
      </div>
    </Section>
  );
}
