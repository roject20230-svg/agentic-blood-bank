/** First-visit tour: 3-4 short steps per role in a dialog. Skippable; reopened from the account menu. */
import { useEffect, useState } from "react";
import { Button, Icon, Modal, type IconName } from "@/design-system";
import type { Role } from "@/features/auth/types";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { markTourSeen, OPEN_TOUR_EVENT, tourSeen } from "../tourState";

const ICONS: Record<Role, IconName[]> = {
  admin: ["list", "menu", "sparkle", "play"],
  staff: ["list", "drop", "sparkle"],
  lab: ["activity", "check-circle", "shield-check"],
  requester: ["hospital", "plus", "alert-triangle"],
  donor: ["heart", "calendar", "drop"],
};

export function Tour({ role }: { role: Role }) {
  const { t, lang } = useI18n();
  const s = t.guide.tour;
  const steps = s[role];
  const [open, setOpen] = useState(() => !tourSeen(role));
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const reopen = () => {
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_TOUR_EVENT, reopen);
    return () => window.removeEventListener(OPEN_TOUR_EVENT, reopen);
  }, []);

  const close = () => {
    markTourSeen(role);
    setOpen(false);
  };
  const step = steps[index];
  if (!step) return null;
  const last = index === steps.length - 1;

  return (
    <Modal
      open={open}
      onClose={close}
      title={step.title}
      description={step.text}
      media={
        <span className="mt-2 flex size-20 items-center justify-center rounded-full bg-blush text-brand">
          <Icon name={ICONS[role][index] ?? "info"} size={38} />
        </span>
      }
    >
      <div className="flex items-center justify-between gap-3 pt-2">
        <span className="flex gap-1.5" role="img" aria-label={interpolate(s.step, { n: formatNumber(index + 1, lang), total: formatNumber(steps.length, lang) })}>
          {steps.map((item, i) => (
            <span key={item.title} className={cn("h-2 rounded-full transition-[width] duration-200", i === index ? "w-6 bg-brand" : "w-2 bg-border")} />
          ))}
        </span>
        <span className="flex gap-2">
          <Button variant="ghost" onClick={index === 0 ? close : () => setIndex(index - 1)}>{index === 0 ? s.skip : s.back}</Button>
          <Button onClick={last ? close : () => setIndex(index + 1)}>{last ? s.done : s.next}</Button>
        </span>
      </div>
    </Modal>
  );
}
