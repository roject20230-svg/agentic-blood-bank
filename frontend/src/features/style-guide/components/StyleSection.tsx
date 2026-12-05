/** One titled block of the style guide; reveals on scroll. */
import type { ReactNode } from "react";
import { Reveal } from "@/design-system";

interface StyleSectionProps {
  id: string;
  title: string;
  children: ReactNode;
}

/** Section with an anchor id (deep-linkable: /en/_ui#buttons). */
export function StyleSection({ id, title, children }: StyleSectionProps) {
  return (
    <Reveal as="section" className="scroll-mt-24 border-t border-border py-10">
      <h2 id={id} className="mb-6 text-2xl font-extrabold text-ink">
        {title}
      </h2>
      {children}
    </Reveal>
  );
}

/** Small caption above a row of examples. */
export function Caption({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-xs font-bold tracking-wide text-muted">{children}</p>;
}
