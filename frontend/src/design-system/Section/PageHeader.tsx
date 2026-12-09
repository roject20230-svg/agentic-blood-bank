/**
 * PageHeader: the top band of every inner page (S-02 … S-90): breadcrumb-free
 * title + lead on the start side, the 3D blood drop on the end side, soft
 * pink→cream gradient and floating cells kept fully inside the band.
 * Uses the CSS entrance (not motion): it is the page's largest text (LCP).
 */
import type { ReactNode } from "react";
import { images } from "@/assets/images";
import { FloatingDecor } from "../Decor";
import { Picture, sizesForHeight } from "../Picture";
import { Section } from "./Section";

export interface PageHeaderProps {
  title: ReactNode;
  lead?: ReactNode;
  eyebrow?: ReactNode;
  /** Extra content under the lead (e.g. a badge row). */
  children?: ReactNode;
  /** Hide the drop illustration (e.g. on dense tool pages). */
  withArt?: boolean;
}

/** Inner-page header band with an H1. */
export function PageHeader({ title, lead, eyebrow, children, withArt = true }: PageHeaderProps) {
  return (
    <Section
      tone="soft"
      spacing="none"
      className="border-b border-border"
      containerClassName="flex items-center justify-between gap-8 py-10 md:py-14"
      decor={
        <FloatingDecor
          items={[
            { image: "bloodCell", size: 40, top: "18%", start: "46%", duration: 11, opacity: 0.5 },
            { image: "bloodCell", size: 28, top: "64%", start: "58%", duration: 13, delay: 2, opacity: 0.35 },
          ]}
        />
      }
    >
      <div className="animate-enter flex max-w-2xl flex-col gap-3">
        {eyebrow && <p className="text-sm font-bold text-brand">{eyebrow}</p>}
        <h1 className="text-h2 font-extrabold text-ink md:text-h1">{title}</h1>
        {lead && <p className="text-lead text-muted">{lead}</p>}
        {children}
      </div>
      {withArt && (
        <div className="relative hidden shrink-0 md:block" aria-hidden="true">
          <div className="absolute inset-0 -m-6 rounded-full bg-glow" />
          <Picture image={images.bloodDrop3d} alt="" sizes={sizesForHeight(images.bloodDrop3d, 176)} className="relative h-44 w-auto drop-shadow-lg" priority />
        </div>
      )}
    </Section>
  );
}
