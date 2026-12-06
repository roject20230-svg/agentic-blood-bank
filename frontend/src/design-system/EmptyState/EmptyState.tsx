/** EmptyState: friendly "nothing here" message with an optional action. */
import type { ReactNode } from "react";
import { Icon, type IconName } from "../Icon";

export interface EmptyStateProps {
  icon?: IconName;
  title: string;
  text?: string;
  action?: ReactNode;
}

export function EmptyState({ icon = "check-circle", title, text, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span className="mb-2 flex size-12 items-center justify-center rounded-full bg-blush text-brand">
        <Icon name={icon} size={24} />
      </span>
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="max-w-md text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
