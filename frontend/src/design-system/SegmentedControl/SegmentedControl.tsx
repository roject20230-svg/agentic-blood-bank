/**
 * SegmentedControl: pick one of 2-5 options (filters such as All / Centre / Mobile).
 * A native radio group (keyboard: arrow keys, screen readers: "radio, 2 of 3")
 * styled as pills; the active pill background slides between options with a
 * shared-layout animation (transform only).
 */
import { LayoutGroup, m } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/cn";

export interface SegmentOption<V extends string> {
  value: V;
  label: string;
}

export interface SegmentedControlProps<V extends string> {
  /** Visible or visually hidden group name. */
  label: string;
  hideLabel?: boolean;
  options: readonly SegmentOption<V>[];
  value: V;
  onChange: (value: V) => void;
  className?: string;
}

/** Single-choice pill group. */
export function SegmentedControl<V extends string>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<V>) {
  const name = useId();
  return (
    <fieldset className={cn("flex flex-col gap-2", className)}>
      <legend className={cn("mb-2 text-sm font-semibold text-ink", hideLabel && "sr-only")}>{label}</legend>
      <LayoutGroup id={name}>
        <div className="inline-flex w-fit max-w-full flex-wrap gap-1 rounded-3xl border border-border bg-surface p-1">
          {options.map((option) => {
            const checked = option.value === value;
            return (
              <label
                key={option.value}
                className={cn(
                  "relative cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition-colors duration-150",
                  "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand",
                  checked ? "text-surface" : "text-ink hover:text-brand",
                )}
              >
                <input
                  type="radio"
                  name={name}
                  value={option.value}
                  checked={checked}
                  onChange={() => onChange(option.value)}
                  className="sr-only"
                />
                {checked && (
                  <m.span layoutId="segment-pill" className="absolute inset-0 -z-0 rounded-full bg-brand" />
                )}
                <span className="relative">{option.label}</span>
              </label>
            );
          })}
        </div>
      </LayoutGroup>
    </fieldset>
  );
}
