/**
 * Tabs: WAI-ARIA tabs (tablist/tab/tabpanel). Arrow keys move between tabs
 * (mirrored in RTL), Home/End jump; the active underline slides (transform).
 */
import { LayoutGroup, m } from "motion/react";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

export interface TabItem<V extends string> {
  value: V;
  label: ReactNode;
}

export interface TabsProps<V extends string> {
  label: string;
  tabs: readonly TabItem<V>[];
  value: V;
  onChange: (value: V) => void;
  children: ReactNode;
}

export function Tabs<V extends string>({ label, tabs, value, onChange, children }: TabsProps<V>) {
  const { dir } = useI18n();
  const id = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = dir === "rtl" ? "ArrowLeft" : "ArrowRight";
    const back = dir === "rtl" ? "ArrowRight" : "ArrowLeft";
    const last = tabs.length - 1;
    const target = { [forward]: index === last ? 0 : index + 1, [back]: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const tab = tabs[target];
    if (tab) {
      onChange(tab.value);
      refs.current[target]?.focus();
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <LayoutGroup id={id}>
        <div role="tablist" aria-label={label} className="flex gap-6 overflow-x-auto border-b border-border">
          {tabs.map((tab, index) => {
            const selected = tab.value === value;
            return (
              <button
                key={tab.value}
                ref={(el) => {
                  refs.current[index] = el;
                }}
                role="tab"
                id={`${id}-tab-${tab.value}`}
                aria-selected={selected}
                aria-controls={`${id}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(tab.value)}
                onKeyDown={(event) => onKey(event, index)}
                className={cn(
                  "relative whitespace-nowrap pb-3 text-nav transition-colors duration-150",
                  selected ? "font-bold text-brand" : "font-medium text-muted hover:text-ink",
                )}
              >
                {tab.label}
                {selected && <m.span layoutId="tab-underline" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand" />}
              </button>
            );
          })}
        </div>
      </LayoutGroup>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`}>
        {children}
      </div>
    </div>
  );
}
