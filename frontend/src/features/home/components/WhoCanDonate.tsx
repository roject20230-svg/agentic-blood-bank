/**
 * S-01 "Who can donate?" (lazy chunk): four condition cards (age, weight,
 * health, interval) and, beside them, the red mini-quiz card (its own chunk,
 * see quiz/QuizCard.tsx), which links to the full eligibility check (S-02).
 */
import { lazy, Suspense } from "react";
import { Card, Icon, Section, SectionHeader, Stagger, StaggerItem, type IconName } from "@/design-system";
import { useI18n } from "@/i18n";

const QuizCard = lazy(() => import("../quiz/QuizCard"));

const CARDS: readonly { key: "age" | "weight" | "health" | "interval"; icon: IconName }[] = [
  { key: "age", icon: "user" },
  { key: "weight", icon: "scale" },
  { key: "health", icon: "activity" },
  { key: "interval", icon: "calendar" },
];

export default function WhoCanDonate() {
  const { t } = useI18n();
  const w = t.home.who;
  return (
    <Section tone="soft" labelledBy="who-title">
      <SectionHeader id="who-title" eyebrow={w.eyebrow} title={w.title} lead={w.lead} gap={32} />
      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-stretch">
        <Stagger as="ul" gap={0.1} className="grid gap-4 sm:grid-cols-2">
          {CARDS.map((card) => (
            <StaggerItem as="li" key={card.key}>
              <Card interactive className="flex h-full items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blush text-brand">
                  <Icon name={card.icon} size={24} />
                </span>
                <div>
                  <h3 className="text-lg font-bold text-ink">{w.cards[card.key].title}</h3>
                  <p className="mt-1 text-muted">{w.cards[card.key].text}</p>
                </div>
              </Card>
            </StaggerItem>
          ))}
        </Stagger>
        <Suspense fallback={<div className="min-h-[22rem] rounded-lg bg-deep" aria-hidden="true" />}>
          <QuizCard />
        </Suspense>
      </div>
    </Section>
  );
}
