/**
 * Footer: the dark site footer (brand + about text, link columns, bottom line).
 * Content comes from props so the app passes translated, localized links.
 */
import type { ReactNode } from "react";
import { useI18n } from "@/i18n";
import { FooterLink } from "./FooterLink";

export interface FooterColumn {
  title: string;
  links: readonly { to: string; label: string; external?: boolean }[];
}

export interface FooterProps {
  brand: ReactNode;
  about: ReactNode;
  columns: readonly FooterColumn[];
  /** Bottom line, e.g. copyright. */
  bottom: ReactNode;
}

/** Site footer with link columns. */
export function Footer({ brand, about, columns, bottom }: FooterProps) {
  const { t } = useI18n();
  return (
    <footer className="bg-ink text-cream">
      <div className="container-site grid gap-10 py-14 md:py-20 lg:grid-cols-[1.4fr_3fr]">
        <div className="flex max-w-sm flex-col gap-4">
          {brand}
          <p className="text-sm leading-relaxed text-cream/75">{about}</p>
        </div>
        <nav aria-label={t.a11y.footerNav} className="grid gap-8 sm:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title}>
              <h2 className="mb-3 text-sm font-bold tracking-wide text-gold-light">{column.title}</h2>
              <ul className="flex flex-col gap-1.5">
                {column.links.map((link) => (
                  <li key={link.to}>
                    <FooterLink to={link.to} external={link.external}>
                      {link.label}
                    </FooterLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="border-t border-cream/10">
        <p className="container-site py-5 text-sm text-cream/70">{bottom}</p>
      </div>
    </footer>
  );
}
