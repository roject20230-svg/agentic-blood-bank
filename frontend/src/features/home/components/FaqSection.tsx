/** S-01 FAQ: heading on the start side, accordion on the end side (header gap 24px). */
import { Accordion, Reveal, Section, SectionHeader } from "@/design-system";
import { useI18n } from "@/i18n";

export function FaqSection() {
  const { t } = useI18n();
  const items = t.home.faq.items.map((item, index) => ({ id: `faq-${index}`, title: item.q, content: item.a }));
  return (
    <Section labelledBy="faq-title" containerClassName="grid gap-6 lg:grid-cols-[1fr_1.6fr] lg:gap-12">
      <SectionHeader id="faq-title" eyebrow={t.home.faq.eyebrow} title={t.home.faq.title} className="self-start lg:sticky lg:top-28 lg:mb-0" />
      <Reveal>
        <Accordion items={items} defaultOpen={["faq-0"]} />
      </Reveal>
    </Section>
  );
}
