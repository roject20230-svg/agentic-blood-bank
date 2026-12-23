/**
 * AuthLayout: two columns for S-04/S-05: the form card on the start side, a branded
 * panel on the end side (hidden on phones so the form comes first).
 *
 * Two looks, so nobody confuses a donor login with a team login (FR-02):
 * - "donor" (default): warm soft band, 3D logo over a pink glow, floating cells;
 * - "staff" / "hospital": dark band, a portal badge, an emblem (shield / hospital) and who
 *   the tab is for.
 */
import type { ReactNode } from "react";
import { images } from "@/assets/images";
import { Card, FloatingDecor, Icon, Picture, Section, sizesForHeight } from "@/design-system";
import type { Portal } from "@/features/auth/types";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

interface AuthLayoutProps {
  title: string;
  lead: string;
  children: ReactNode;
  /** Shown above the title inside the card (e.g. the portal switch). */
  top?: ReactNode;
  portal?: Portal;
}

/** Centered auth form with a decorative side panel. */
export function AuthLayout({ title, lead, children, top, portal = "donor" }: AuthLayoutProps) {
  const { t } = useI18n();
  const staff = portal !== "donor";
  const s = portal === "hospital" ? t.auth.hospitalLogin : portal === "admin" ? t.auth.adminLogin : t.auth.staffLogin;
  const emblem = portal === "hospital" ? "hospital" : portal === "admin" ? "user" : "shield-check";
  return (
    <Section
      tone={staff ? "ink" : "soft"}
      containerClassName="grid grid-cols-1 items-center gap-12 lg:grid-cols-2"
      decor={
        staff ? undefined : (
          <FloatingDecor
            items={[
              { image: "bloodCell", size: 56, top: "12%", start: "6%", duration: 12, opacity: 0.35 },
              { image: "bloodCell", size: 36, top: "74%", start: "44%", duration: 10, delay: 1.5, opacity: 0.3 },
            ]}
          />
        )
      }
    >
      <div className="animate-enter w-full max-w-md justify-self-center lg:justify-self-start">
        <Card padding="lg" className={cn("max-sm:p-6", staff && "border-t-4 border-t-gold")}>
          {top}
          {staff && (
            <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-bold text-cream">
              <Icon name={emblem} size={14} />
              {s.badge}
            </p>
          )}
          <h1 className="text-h3 font-semibold text-ink">{title}</h1>
          {staff && <p className="mt-1 text-sm font-semibold text-brand-deep">{s.who}</p>}
          <p className="mt-2 mb-6 text-muted">{lead}</p>
          {children}
        </Card>
      </div>
      {staff ? (
        <div className="relative hidden flex-col items-center gap-6 text-center lg:flex" aria-hidden="true">
          <div className="relative flex size-72 items-center justify-center rounded-full border border-cream/15 bg-cream/5">
            <span className="flex size-40 items-center justify-center rounded-full bg-gold/15 text-gold">
              <Icon name={emblem} size={88} />
            </span>
          </div>
          <ul className="flex flex-col gap-2 text-start text-cream/90">
            {s.points.map((point) => (
              <li key={point} className="flex items-center gap-2 font-semibold">
                <Icon name="check-circle" size={18} className="text-gold" />
                {point}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="relative hidden flex-col items-center gap-6 text-center lg:flex" aria-hidden="true">
          <div className="relative flex size-80 items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-glow" />
            <Picture image={images.logoMark3d} alt="" sizes={sizesForHeight(images.logoMark3d, 240)} className="relative h-60 w-auto drop-shadow-xl" />
          </div>
          <p className="max-w-sm text-h4 font-semibold text-brand-deep">{t.meta.tagline}</p>
        </div>
      )}
    </Section>
  );
}
