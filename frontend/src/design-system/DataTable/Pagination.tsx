/** Pagination bar: "1–20 of 253" + previous/next buttons (server-side pages). */
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { Button } from "../Button";

export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const { t, lang } = useI18n();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label={t.dashboard.table.pagination} className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
      <p className="text-sm text-muted" aria-live="polite">
        {interpolate(t.dashboard.table.range, {
          from: formatNumber(from, lang),
          to: formatNumber(to, lang),
          total: formatNumber(total, lang),
        })}
      </p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" leadingIcon="arrow-left" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          {t.dashboard.table.previous}
        </Button>
        <span className="text-sm font-semibold text-ink">
          {interpolate(t.dashboard.table.pageOf, { page: formatNumber(page, lang), pages: formatNumber(pages, lang) })}
        </span>
        <Button size="sm" variant="outline" trailingIcon="arrow-right" disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
          {t.dashboard.table.next}
        </Button>
      </div>
    </nav>
  );
}
