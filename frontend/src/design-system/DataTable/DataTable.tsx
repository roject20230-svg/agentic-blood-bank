/**
 * DataTable: the one table used by every dashboard list.
 *
 * - Semantic <table> with a caption; sortable headers are buttons with aria-sort.
 * - Loading (skeleton rows), error (alert + retry) and empty states built in.
 * - Rows can be clickable (open a side panel): keyboard Enter/Space too.
 * - Scrolls horizontally on small screens instead of squashing columns. The scroll box
 *   is `relative` so absolutely positioned content (sr-only header labels) stays inside it
 *   and can never widen the page on phones.
 * Server-driven: the parent owns sort/page state (usually in the URL).
 */
import type { KeyboardEvent, ReactNode } from "react";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { Alert } from "../Alert";
import { Button } from "../Button";
import { EmptyState } from "../EmptyState";
import { Icon } from "../Icon";
import { Skeleton } from "../Skeleton";
import { Pagination, type PaginationProps } from "./Pagination";

export interface Column<T> {
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** API ordering field; makes the header sortable. */
  sortKey?: string;
  className?: string;
  /** Right/left alignment follows the reading direction: "end" for numbers. */
  align?: "start" | "end";
}

export interface SortState {
  key: string;
  direction: "asc" | "desc";
}

export interface DataTableProps<T> {
  caption: string;
  columns: readonly Column<T>[];
  rows: readonly T[] | undefined;
  getRowId: (row: T) => string | number;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  emptyTitle: string;
  emptyText?: string;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  pagination?: PaginationProps;
  onRowClick?: (row: T) => void;
  /** Highlight one row (e.g. the one open in the side panel). */
  activeRowId?: string | number | null;
  toolbar?: ReactNode;
}

/** Generic table with sorting, pagination and all data states. */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  isLoading = false,
  isError = false,
  onRetry,
  emptyTitle,
  emptyText,
  sort,
  onSortChange,
  pagination,
  onRowClick,
  activeRowId,
  toolbar,
}: DataTableProps<T>) {
  const { t } = useI18n();

  const toggleSort = (key: string) => {
    if (!onSortChange) return;
    const direction = sort?.key === key && sort.direction === "asc" ? "desc" : "asc";
    onSortChange({ key, direction });
  };

  const onRowKey = (event: KeyboardEvent<HTMLTableRowElement>, row: T) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <div className="overflow-hidden rounded-md border border-border bg-surface shadow-card">
      {toolbar && <div className="flex flex-wrap items-end gap-4 border-b border-border p-4">{toolbar}</div>}
      {isError ? (
        <div className="p-4">
          <Alert
            tone="danger"
            title={t.errors.loadFailed}
            action={
              onRetry && (
                <Button size="sm" variant="outline" onClick={onRetry}>
                  {t.actions.tryAgain}
                </Button>
              )
            }
          />
        </div>
      ) : (
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
          <table className="w-full min-w-[40rem] border-collapse text-sm" aria-busy={isLoading || undefined}>
            <caption className="sr-only">{caption}</caption>
            <thead className="bg-page text-start text-xs font-bold tracking-wide text-muted">
              <tr>
                {columns.map((column) => {
                  const active = sort?.key === column.sortKey;
                  const ariaSort = active ? (sort?.direction === "asc" ? "ascending" : "descending") : column.sortKey ? "none" : undefined;
                  return (
                    <th
                      key={column.key}
                      scope="col"
                      aria-sort={ariaSort}
                      className={cn("px-4 py-3 font-bold", column.align === "end" ? "text-end" : "text-start", column.className)}
                    >
                      {column.sortKey && onSortChange ? (
                        <button
                          type="button"
                          onClick={() => toggleSort(column.sortKey ?? column.key)}
                          className={cn("inline-flex items-center gap-1 rounded-sm hover:text-ink", active && "text-ink")}
                        >
                          {column.header}
                          <Icon
                            name="chevron-down"
                            size={14}
                            className={cn(
                              "transition-transform duration-150",
                              !active && "opacity-30",
                              active && sort?.direction === "asc" && "rotate-180",
                            )}
                          />
                        </button>
                      ) : (
                        column.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading &&
                Array.from({ length: 5 }, (_, index) => (
                  <tr key={`skeleton-${index}`}>
                    {columns.map((column) => (
                      <td key={column.key} className="px-4 py-3">
                        <Skeleton shape="text" className="w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))}
              {!isLoading &&
                rows?.map((row) => {
                  const id = getRowId(row);
                  return (
                    <tr
                      key={id}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      onKeyDown={onRowClick ? (event) => onRowKey(event, row) : undefined}
                      tabIndex={onRowClick ? 0 : undefined}
                      aria-selected={onRowClick ? activeRowId === id : undefined}
                      className={cn(
                        "transition-colors duration-150",
                        onRowClick && "cursor-pointer hover:bg-blush/50 focus-visible:bg-blush/50",
                        activeRowId === id && "bg-blush/60",
                      )}
                    >
                      {columns.map((column) => (
                        <td key={column.key} className={cn("px-4 py-3 text-ink", column.align === "end" && "text-end", column.className)}>
                          {column.render(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {!isLoading && rows?.length === 0 && <EmptyState title={emptyTitle} text={emptyText} />}
        </div>
      )}
      {pagination && !isError && pagination.total > 0 && <Pagination {...pagination} />}
    </div>
  );
}
