/**
 * BloodGroupPicker: choose one of the eight blood groups.
 * A native radio group (arrow keys, "radio, 3 of 8" for screen readers) drawn
 * as chips; the selected chip is red. Optional `needed` groups get a small red
 * dot that pulses softly (stock is low right now), also announced as text.
 */
import { useId } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { BLOOD_GROUPS, type BloodGroup } from "./BloodGroupTag";

export interface BloodGroupPickerProps {
  label: string;
  hideLabel?: boolean;
  value: BloodGroup | null;
  onChange: (group: BloodGroup) => void;
  /** Groups needed now (red dot). */
  needed?: ReadonlySet<BloodGroup>;
  /** Text under the chips (e.g. what the red dot means). */
  hint?: string;
  /** Inverted chips for red sections. */
  inverted?: boolean;
  className?: string;
}

export function BloodGroupPicker({ label, hideLabel = false, value, onChange, needed, hint, inverted = false, className }: BloodGroupPickerProps) {
  const { t } = useI18n();
  const name = useId();
  const hintId = `${name}-hint`;
  return (
    <fieldset className={cn("flex flex-col gap-2", className)} aria-describedby={hint ? hintId : undefined}>
      <legend className={cn("mb-2 text-sm font-semibold", inverted ? "text-surface" : "text-ink", hideLabel && "sr-only")}>{label}</legend>
      <div className="grid grid-cols-4 gap-2">
        {BLOOD_GROUPS.map((group) => {
          const checked = group === value;
          const isNeeded = needed?.has(group) ?? false;
          return (
            <label
              key={group}
              className={cn(
                "relative flex h-10 cursor-pointer items-center justify-center rounded-sm text-base font-extrabold tracking-wide transition-[background-color,color,transform] duration-150 ease-out active:scale-95",
                "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                checked
                  ? inverted
                    ? "bg-surface text-brand-deep"
                    : "bg-brand text-surface"
                  : inverted
                    ? "bg-surface/15 text-surface hover:bg-surface/25"
                    : "bg-blush text-brand-deep hover:bg-artery/45",
              )}
            >
              <input type="radio" name={name} value={group} checked={checked} onChange={() => onChange(group)} className="sr-only" />
              <bdi dir="ltr">{group.replace("-", "−")}</bdi>
              {isNeeded && (
                <>
                  <span
                    aria-hidden="true"
                    className={cn("animate-pulse-soft absolute end-1 top-1 size-2 rounded-full ring-2", checked ? "bg-gold ring-brand" : "bg-brand ring-surface")}
                  />
                  <span className="sr-only">{t.bloodStatus.critical}</span>
                </>
              )}
            </label>
          );
        })}
      </div>
      {hint && (
        <p id={hintId} className={cn("text-xs", inverted ? "text-surface/85" : "text-muted")}>
          {hint}
        </p>
      )}
    </fieldset>
  );
}
