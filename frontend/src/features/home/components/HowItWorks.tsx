/**
 * S-01 "How it works": four numbered steps (header → content gap 40px).
 * On scroll the cards reveal one by one, and on wide screens a thin red line
 * draws behind them from the first step to the last (visible in the gaps,
 * like a path). Transform/opacity only; reduced motion shows everything at once.
 */
import { m } from "motion/react";
import { Card, Icon, Section, SectionHeader, Stagger, StaggerItem, type IconName } from "@/design-system";
import { formatNumber, useI18n } from "@/i18n";

const ICONS: readonly IconName[] = ["check-circle", "user", "phone", "drop"];

/** Seconds between two cards; the line draws while the cards appear. */
const CARD_GAP = 0.15;

export function HowItWorks() {
  const { t, lang } = useI18n();
  return (
    <Section labelledBy="how-title">
      <SectionHeader id="how-title" eyebrow={t.home.how.eyebrow} title={t.home.how.title} lead={t.home.how.lead} gap={40} />
      <div className="relative">
        {/* Connector: from the centre of the first column to the centre of the last, at icon height (card padding 24 + half icon 24). */}
        <m.span
          aria-hidden="true"
          className="absolute inset-x-[12.5%] top-12 hidden h-0.5 origin-left rounded-full bg-linear-to-r from-artery via-brand to-artery lg:block rtl:origin-right"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 1.1, delay: 0.15, ease: [0.65, 0, 0.35, 1] }}
        />
        <Stagger as="ol" gap={CARD_GAP} className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {t.home.how.steps.map((step, index) => (
            <StaggerItem as="li" key={step.title}>
              <Card interactive className="flex h-full flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="flex size-12 items-center justify-center rounded-md bg-blush text-brand">
                    <Icon name={ICONS[index] ?? "drop"} size={24} />
                  </span>
                  <span className="text-h3 font-extrabold text-brand/75" aria-hidden="true">
                    {formatNumber(index + 1, lang, { minimumIntegerDigits: lang === "en" ? 2 : 1 })}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                <p className="text-muted">{step.text}</p>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </Section>
  );
}
