/** A tracking code shown large, with a copy button (clipboard) that confirms "Copied". */
import { useState } from "react";
import { Icon } from "@/design-system";
import { useI18n } from "@/i18n";

export function RequestCode({ code }: { code: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked: the code is still visible and selectable */
    }
  };
  return (
    <div className="inline-flex items-center gap-2 rounded-md border-2 border-dashed border-brand/40 bg-surface px-4 py-2">
      <span dir="ltr" className="text-h4 font-extrabold tracking-wider text-brand-deep select-all">
        {code}
      </span>
      <button
        type="button"
        onClick={copy}
        className="inline-flex items-center gap-1 rounded-sm px-2 py-1 text-sm font-semibold text-brand transition-colors hover:bg-blush"
      >
        <Icon name={copied ? "check" : "copy"} size={16} />
        <span aria-live="polite">{copied ? t.actions.copied : t.actions.copy}</span>
      </button>
    </div>
  );
}
