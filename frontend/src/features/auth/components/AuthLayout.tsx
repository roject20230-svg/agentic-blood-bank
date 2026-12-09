/**
 * AuthLayout: two columns for S-04/S-05: the form card on the start side,
 * a soft branded panel (3D logo over a pink glow, floating cells) on the end
 * side. The panel is hidden on phones so the form comes first.
 */
import type { ReactNode } from "react";
import { images } from "@/assets/images";
import { Card, FloatingDecor, Picture, Section, sizesForHeight } from "@/design-system";
import { useI18n } from "@/i18n";

interface AuthLayoutProps {
  title: string;
  lead: string;
  children: ReactNode;
}

/** Centered auth form with a decorative side panel. */
export function AuthLayout({ title, lead, children }: AuthLayoutProps) {
  const { t } = useI18n();
  return (
    <Section
      tone="soft"
      containerClassName="grid items-center gap-12 lg:grid-cols-2"
      decor={
        <FloatingDecor
          items={[
            { image: "bloodCell", size: 56, top: "12%", start: "6%", duration: 12, opacity: 0.35 },
            { image: "bloodCell", size: 36, top: "74%", start: "44%", duration: 10, delay: 1.5, opacity: 0.3 },
          ]}
        />
      }
    >
      <div className="animate-enter w-full max-w-md justify-self-center lg:justify-self-start">
        <Card padding="lg" className="max-sm:p-6">
          <h1 className="text-h3 font-semibold text-ink">{title}</h1>
          <p className="mt-2 mb-6 text-muted">{lead}</p>
          {children}
        </Card>
      </div>
      <div className="relative hidden flex-col items-center gap-6 text-center lg:flex" aria-hidden="true">
        <div className="relative flex size-80 items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-glow" />
          <Picture image={images.logoMark3d} alt="" sizes={sizesForHeight(images.logoMark3d, 240)} className="relative h-60 w-auto drop-shadow-xl" />
        </div>
        <p className="max-w-sm text-h4 font-semibold text-brand-deep">{t.meta.tagline}</p>
      </div>
    </Section>
  );
}
