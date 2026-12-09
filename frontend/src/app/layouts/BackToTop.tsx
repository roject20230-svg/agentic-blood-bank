/**
 * Floating "back to top" button (public site). Appears after the visitor has
 * scrolled more than a screen and a half; sits in the bottom-end corner
 * (right in English, left in Arabic). Shows/hides with opacity + transform.
 * Smooth scroll, except for people who ask for reduced motion.
 */
import { useEffect, useState } from "react";
import { Icon } from "@/design-system";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";

export function BackToTop() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(window.scrollY > window.innerHeight * 1.5);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={toTop}
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      className={cn(
        // Bottom-start: the assistant's pill owns the bottom-end corner, so neither covers the other.
        "fixed start-5 bottom-5 z-40 flex size-12 items-center justify-center rounded-full bg-brand text-surface shadow-raised",
        "transition-[opacity,transform,background-color] duration-200 ease-out hover:bg-brand-deep",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0",
      )}
    >
      <Icon name="arrow-up" size={22} />
      <span className="sr-only">{t.home.backToTop}</span>
    </button>
  );
}
