/**
 * S-90 Privacy & policies: readable long-form text with a sticky table of
 * contents on desktop. The TOC highlights the section in view (one
 * IntersectionObserver, no scroll listener).
 */
import { useEffect, useState } from "react";
import { PageHeader, Reveal } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/dates";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { policyAr } from "../content/ar";
import { policyEn } from "../content/en";

/** Id of the section currently nearest the top of the viewport. */
function useActiveSection(ids: readonly string[]): string | undefined {
  const [active, setActive] = useState<string | undefined>(ids[0]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-20% 0px -65% 0px" },
    );
    ids.forEach((id) => {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    });
    return () => observer.disconnect();
  }, [ids]);
  return active;
}

export function PrivacyPage() {
  const { t, lang } = useI18n();
  useDocumentTitle(t.privacy.title, t.meta.siteName);
  const policy = lang === "ar" ? policyAr : policyEn;
  const active = useActiveSection(policy.sections.map((s) => s.id));

  return (
    <>
      <PageHeader title={t.privacy.title} lead={t.privacy.lead}>
        <p className="text-sm text-muted">
          {interpolate(t.privacy.updated, { date: formatDate(policy.updated, lang, { weekday: undefined, year: "numeric" }) })}
        </p>
      </PageHeader>
      <div className="container-site grid gap-10 py-10 md:py-14 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label={t.privacy.toc} className="lg:sticky lg:top-28 lg:self-start">
          <p className="mb-3 text-sm font-bold text-muted">{t.privacy.toc}</p>
          <ul className="flex flex-col border-s-2 border-border">
            {policy.sections.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={active === section.id ? "location" : undefined}
                  className={cn(
                    "-ms-0.5 block border-s-2 py-1.5 ps-4 text-sm transition-colors duration-150",
                    active === section.id ? "border-brand font-bold text-brand" : "border-transparent text-ink hover:text-brand",
                  )}
                >
                  {section.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <article className="flex max-w-3xl flex-col gap-10">
          {policy.sections.map((section) => (
            <Reveal key={section.id} as="section">
              <h2 id={section.id} className="mb-3 scroll-mt-28 text-h3 font-semibold text-ink">
                {section.title}
              </h2>
              <div className="flex flex-col gap-3 text-lead leading-relaxed text-ink/90">
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul className="flex list-disc flex-col gap-2 ps-6 marker:text-brand">
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </div>
            </Reveal>
          ))}
        </article>
      </div>
    </>
  );
}
