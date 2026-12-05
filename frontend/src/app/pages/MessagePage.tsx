/**
 * MessagePage: a centred icon + title + text + "back home" layout shared by
 * the 404, "coming soon" and error pages (one layout, three messages).
 */
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/design-system";

interface MessagePageProps {
  icon: IconName;
  title: string;
  text: string;
  /** Usually a ButtonLink/Button back to safety. */
  action: ReactNode;
}

/** Simple full-width message section. */
export function MessagePage({ icon, title, text, action }: MessagePageProps) {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-5 px-4 py-24 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-blush text-brand">
        <Icon name={icon} size={32} />
      </span>
      <h1 className="text-3xl font-extrabold text-ink">{title}</h1>
      <p className="text-lg text-muted">{text}</p>
      {action}
    </section>
  );
}
