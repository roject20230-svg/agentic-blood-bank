/**
 * LanguageSwitch: EN ⇄ AR toggle that keeps the user on the same page
 * (path, query string and #hash are preserved; only /en <-> /ar changes).
 * The other language's dictionary is prefetched on hover/focus/touch, so the
 * switch feels instant.
 */
import { Link, useLocation } from "react-router-dom";
import { Icon } from "@/design-system";
import { cn } from "@/lib/cn";
import { loadDictionary, otherLang, switchLangPath, useI18n } from "@/i18n";

interface LanguageSwitchProps {
  className?: string;
}

/** Link to the current page in the other language. */
export function LanguageSwitch({ className }: LanguageSwitchProps) {
  const { lang, t } = useI18n();
  const location = useLocation();
  const target = otherLang(lang);
  const to = `${switchLangPath(location.pathname, target)}${location.search}${location.hash}`;

  return (
    <Link
      to={to}
      hrefLang={target}
      onPointerEnter={() => void loadDictionary(target)}
      onFocus={() => void loadDictionary(target)}
      onTouchStart={() => void loadDictionary(target)}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-bold text-ink",
        "transition-[color,border-color,transform] duration-150 ease-out hover:-translate-y-px hover:border-brand hover:text-brand",
        className,
      )}
    >
      <Icon name="globe" size={16} />
      {/* visible code + hidden full sentence: the accessible name contains the visible text (WCAG 2.5.3) */}
      <span lang={target}>{t.a11y.switchLanguageShort}</span>
      <span className="sr-only">{t.a11y.switchLanguage}</span>
    </Link>
  );
}
