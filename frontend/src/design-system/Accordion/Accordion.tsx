/**
 * Accordion: expandable question/answer list (FAQ).
 *
 * Accessible (WAI-ARIA accordion pattern): each header is a <button> with
 * aria-expanded/aria-controls inside a real heading; panels are labelled
 * regions; ArrowUp/ArrowDown/Home/End move between headers; closed panels
 * are `inert` so their links cannot be tabbed into.
 *
 * Smooth height without measuring: the panel is a CSS grid whose row goes
 * from 0fr to 1fr (the "grid-rows trick"); the chevron rotates (transform).
 */
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon } from "../Icon";

export interface AccordionItem {
  /** Stable id, unique within this accordion. */
  id: string;
  title: ReactNode;
  content: ReactNode;
}

export interface AccordionProps {
  items: readonly AccordionItem[];
  /** "single" closes the others when one opens; "multiple" lets many stay open. */
  type?: "single" | "multiple";
  /** Ids open on first render. */
  defaultOpen?: readonly string[];
  /** Heading level of item titles, to fit the page outline. */
  headingLevel?: "h2" | "h3" | "h4";
  className?: string;
}

/** List of collapsible sections. */
export function Accordion({ items, type = "single", defaultOpen = [], headingLevel: Heading = "h3", className }: AccordionProps) {
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(defaultOpen));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const toggle = (id: string) => {
    setOpen((current) => {
      const next = new Set(type === "single" ? [] : current);
      if (!current.has(id)) next.add(id);
      return next;
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = items.length - 1;
    const target = { ArrowDown: index === last ? 0 : index + 1, ArrowUp: index === 0 ? last : index - 1, Home: 0, End: last }[
      event.key
    ];
    if (target === undefined) return;
    event.preventDefault();
    buttons.current[target]?.focus();
  };

  return (
    <div className={cn("divide-y divide-border rounded-md border border-border bg-surface", className)}>
      {items.map((item, index) => {
        const isOpen = open.has(item.id);
        const buttonId = `${baseId}-${item.id}-button`;
        const panelId = `${baseId}-${item.id}-panel`;
        return (
          <div key={item.id}>
            <Heading className="m-0">
              <button
                ref={(el) => {
                  buttons.current[index] = el;
                }}
                id={buttonId}
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-base font-bold transition-colors duration-150",
                  isOpen ? "text-brand" : "text-ink hover:text-brand",
                )}
              >
                <span>{item.title}</span>
                <Icon
                  name="chevron-down"
                  size={20}
                  className={cn("transition-transform duration-300 ease-out", isOpen && "rotate-180")}
                />
              </button>
            </Heading>
            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              inert={!isOpen}
              className={cn(
                "grid transition-[grid-template-rows] duration-300 ease-out",
                isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
              )}
            >
              <div className="overflow-hidden">
                <div
                  className={cn(
                    "px-5 pb-5 text-muted transition-opacity duration-300 ease-out",
                    isOpen ? "opacity-100" : "opacity-0",
                  )}
                >
                  {item.content}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
