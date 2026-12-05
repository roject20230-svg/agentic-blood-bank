/** A titled group of fields inside a long form (fieldset + legend for screen readers). */
import type { ReactNode } from "react";

interface FormSectionProps {
  title: string;
  children: ReactNode;
}

export function FormSection({ title, children }: FormSectionProps) {
  return (
    <fieldset className="flex flex-col gap-5 border-t border-border pt-6 first-of-type:border-0 first-of-type:pt-0">
      <legend className="float-start mb-5 w-full text-h4 font-semibold text-ink">{title}</legend>
      {children}
    </fieldset>
  );
}
