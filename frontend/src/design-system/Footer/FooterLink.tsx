/**
 * FooterLink: a link on the dark footer.
 * Hover/focus: text turns gold, an underline grows from the start side, and a
 * small arrow slides in (→ in English, ← in Arabic). Transform/opacity only.
 */
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "@/i18n";

export interface FooterLinkProps {
  to: string;
  children: ReactNode;
  /** Opens an external site in a new tab. */
  external?: boolean;
}

/** Footer navigation link with the gold hover treatment. */
export function FooterLink({ to, children, external = false }: FooterLinkProps) {
  const { dir } = useI18n();
  const content = (
    <>
      <span className="relative">
        {children}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 -bottom-0.5 h-px scale-x-0 bg-current transition-transform duration-200 ease-out group-hover:scale-x-100 group-focus-visible:scale-x-100 ltr:origin-left rtl:origin-right"
        />
      </span>
      <span
        aria-hidden="true"
        className="opacity-0 transition-[opacity,transform] duration-200 ease-out group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100 ltr:-translate-x-1 rtl:translate-x-1"
      >
        {dir === "rtl" ? "←" : "→"}
      </span>
    </>
  );
  const className = "group inline-flex items-center gap-1.5 py-1 text-cream/85 transition-colors duration-150 hover:text-gold-light focus-visible:text-gold-light";

  return external ? (
    <a href={to} className={className} target="_blank" rel="noopener noreferrer">
      {content}
    </a>
  ) : (
    <Link to={to} className={className}>
      {content}
    </Link>
  );
}
