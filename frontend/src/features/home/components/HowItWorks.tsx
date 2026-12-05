/** S-01 "How it works": four numbered steps (header → content gap 40px). */
import { Card, Icon, Section, SectionHeader, Stagger, StaggerItem, type IconName } from "@/design-system";
import { formatNumber, useI18n } from "@/i18n";

const ICONS: readonly IconName[] = ["check-circle", "user", "phone", "drop"];

export function HowItWorks() {
  const { t, lang } = useI18n();
  return (
    <Section labelledBy="how-title">
      <SectionHeader id="how-title" eyebrow={t.home.how.eyebrow} title={t.home.how.title} lead={t.home.how.lead} gap={40} />
      <Stagger as="ol" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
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
    </Section>
  );
}
