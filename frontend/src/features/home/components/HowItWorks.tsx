/**
 * S-01 "How it works" (lazy chunk, loaded near the viewport).
 * A segmented toggle switches between two journeys:
 * - "I want to donate": register → get verified → donate at an official place → get reminded;
 * - "I need blood": urgent request → hospital confirms → compatible donors alerted →
 *   donors go to the hospital blood bank (donors are never listed publicly).
 * Switching cross-fades and slides the steps (in the reading direction). On
 * wide screens an ECG line runs above the cards, one heartbeat per step,
 * then a dot travels along it. Big outlined step numbers. Transform/opacity only.
 */
import { AnimatePresence, m, type Variants } from "motion/react";
import { useState } from "react";
import { Card, Icon, PulseLine, Section, SectionHeader, SegmentedControl, type IconName } from "@/design-system";
import { formatNumber, useI18n } from "@/i18n";

type Mode = "donate" | "need";

const ICONS: Record<Mode, readonly IconName[]> = {
  donate: ["user", "shield-check", "drop", "calendar"],
  need: ["alert-triangle", "check-circle", "mail", "hospital"],
};

/** One heartbeat above each of the 4 steps (centres of the columns). */
const STEP_BEATS = [0.125, 0.375, 0.625, 0.875] as const;

export default function HowItWorks() {
  const { t, lang, dir } = useI18n();
  const h = t.home.how;
  const [mode, setMode] = useState<Mode>("donate");
  const steps = h[mode];
  // Slide in from the end side, out to the start side (mirrored in Arabic).
  const shift = dir === "rtl" ? -28 : 28;
  const list: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.12 } }, exit: { opacity: 0, x: -shift, transition: { duration: 0.18 } } };
  const item: Variants = { hidden: { opacity: 0, x: shift }, shown: { opacity: 1, x: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] } } };

  return (
    <Section labelledBy="how-title">
      <SectionHeader
        id="how-title"
        eyebrow={h.eyebrow}
        title={h.title}
        lead={h.lead}
        gap={32}
        action={
          <SegmentedControl<Mode>
            label={h.modeLabel}
            hideLabel
            options={[
              { value: "donate", label: h.modes.donate },
              { value: "need", label: h.modes.need },
            ]}
            value={mode}
            onChange={setMode}
          />
        }
      />
      <div className="relative">
        {/* ECG connector above the cards: a heartbeat over each step, then a dot travels along it. */}
        <PulseLine beats={STEP_BEATS} className="mb-3 hidden lg:block" />
        <AnimatePresence mode="wait" initial={false}>
          <m.ol
            key={mode}
            className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4"
            variants={list}
            initial="hidden"
            whileInView="shown"
            exit="exit"
            viewport={{ once: true, amount: 0.2 }}
          >
            {steps.map((step, index) => (
              <m.li key={step.title} variants={item}>
                <Card interactive className="flex h-full flex-col gap-4">
                  <div className="flex items-start justify-between">
                    <span className="flex size-12 items-center justify-center rounded-md bg-blush text-brand">
                      <Icon name={ICONS[mode][index] ?? "drop"} size={24} />
                    </span>
                    <span className="text-outline text-[3.25rem] leading-none font-extrabold" aria-hidden="true">
                      {formatNumber(index + 1, lang, { minimumIntegerDigits: lang === "en" ? 2 : 1 })}
                    </span>
                  </div>
                  <h3 className="text-lg font-semibold text-ink">{step.title}</h3>
                  <p className="text-muted">{step.text}</p>
                </Card>
              </m.li>
            ))}
          </m.ol>
        </AnimatePresence>
      </div>
    </Section>
  );
}
