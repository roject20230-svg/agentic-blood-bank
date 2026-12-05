/** S-34 Inventory: stock chart + every unit (FEFO), filters, discard with reason, label link. */
import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { unitLabelPath, useDashPath } from "@/app/dashboard/paths";
import {
  BLOOD_GROUPS,
  BloodGroupTag,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Input,
  SelectField,
  Skeleton,
  useToast,
  type Column,
} from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useUrlState } from "@/lib/useUrlState";
import { useDiscardUnit, useStock, useUnits } from "../api";
import type { BloodUnit, Component, UnitStatus } from "../types";
import { UnitStatusBadge, daysUntil, shortDate } from "./shared";

const StockChart = lazy(() => import("./StockChart"));
const STATUSES: UnitStatus[] = ["available", "quarantine", "reserved", "issued", "discarded", "expired"];
const COMPONENTS: Component[] = ["whole", "rbc", "platelets", "plasma"];
const DEFAULTS = { ordering: "expires_on" };

export function InventoryPage() {
  const { t, lang } = useI18n();
  const s = t.staff.inventory;
  const c = t.dashboard.common;
  const dash = useDashPath();
  const toast = useToast();
  const state = useUrlState(DEFAULTS);
  const units = useUnits(state.query);
  const stock = useStock();
  const discard = useDiscardUnit();
  const [target, setTarget] = useState<BloodUnit | null>(null);

  const columns: Column<BloodUnit>[] = [
    { key: "unit", header: s.columns.unit, sortKey: "unit_number", render: (u) => <span className="font-semibold" dir="ltr">{u.unit_number}</span> },
    { key: "group", header: s.columns.group, sortKey: "blood_group", render: (u) => <BloodGroupTag group={u.blood_group} size="sm" /> },
    { key: "component", header: s.columns.component, render: (u) => c.components[u.component] },
    { key: "collected", header: s.columns.collected, sortKey: "collected_on", render: (u) => shortDate(u.collected_on, lang) },
    {
      key: "expires",
      header: s.columns.expires,
      sortKey: "expires_on",
      render: (u) => {
        const days = daysUntil(u.expires_on);
        const usable = ["available", "quarantine", "reserved"].includes(u.status);
        return (
          <span className={cn(usable && days <= 3 && "font-semibold text-danger")}>
            {shortDate(u.expires_on, lang)}
            {usable && days >= 0 && (
              <span className="ms-1 text-xs text-muted">({days === 0 ? s.today : interpolate(s.inDays, { days: formatNumber(days, lang) })})</span>
            )}
          </span>
        );
      },
    },
    { key: "status", header: s.columns.status, render: (u) => <UnitStatusBadge status={u.status} /> },
    { key: "request", header: s.columns.request, render: (u) => (u.request_code ? <span dir="ltr">{u.request_code}</span> : c.none) },
    {
      key: "actions",
      header: <span className="sr-only">{c.actions}</span>,
      align: "end",
      render: (u) => (
        <span className="inline-flex gap-2">
          <Link to={dash(unitLabelPath(u.unit_number))} className="rounded-sm px-2 py-1 text-sm font-semibold text-brand hover:bg-blush">
            {s.label}
          </Link>
          {(u.status === "available" || u.status === "quarantine") && (
            <Button size="sm" variant="ghost" onClick={() => setTarget(u)}>
              {s.discard}
            </Button>
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Card className="mb-6">
        <h2 className="text-lg font-semibold text-ink">{s.chart}</h2>
        <p className="mb-4 text-sm text-muted">{s.chartLegend}</p>
        {stock.data ? (
          <Suspense fallback={<Skeleton className="h-64" />}>
            <StockChart rows={stock.data} label={s.chart} />
          </Suspense>
        ) : (
          <Skeleton className="h-64" />
        )}
      </Card>

      <DataTable
        caption={s.title}
        columns={columns}
        rows={units.data?.results}
        getRowId={(u) => u.id}
        isLoading={units.isPending}
        isError={units.isError}
        onRetry={() => units.refetch()}
        emptyTitle={s.empty}
        sort={state.sort}
        onSortChange={state.setSort}
        pagination={{ page: state.page, pageSize: 20, total: units.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {c.search}
              <Input type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={state.get("search")} onChange={(e) => state.set({ search: e.target.value })} dir="ltr" />
            </label>
            <SelectField label={s.columns.status} value={state.get("status")} onChange={(e) => state.set({ status: e.target.value })} placeholder={s.allStatuses} options={STATUSES.map((v) => ({ value: v, label: c.unitStatus[v] }))} />
            <SelectField label={s.columns.group} value={state.get("blood_group")} onChange={(e) => state.set({ blood_group: e.target.value })} placeholder={c.all} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") }))} />
            <SelectField label={s.columns.component} value={state.get("component")} onChange={(e) => state.set({ component: e.target.value })} placeholder={s.allComponents} options={COMPONENTS.map((v) => ({ value: v, label: c.components[v] }))} />
            <SelectField label={s.expiring} value={state.get("expiring_within")} onChange={(e) => state.set({ expiring_within: e.target.value })} placeholder={s.anyTime} options={[{ value: "3", label: s.days3 }, { value: "7", label: s.days7 }]} />
          </>
        }
      />

      <ConfirmDialog
        open={target !== null}
        onClose={() => {
          setTarget(null);
          discard.reset();
        }}
        title={interpolate(s.discardTitle, { unit: target?.unit_number ?? "" })}
        description={s.discardText}
        confirmLabel={s.discard}
        tone="danger"
        reasonLabel={s.discardReason}
        pending={discard.isPending}
        error={apiErrorText(t, discard.error)}
        onConfirm={(reason) =>
          target &&
          discard.mutate(
            { id: target.id, reason },
            {
              onSuccess: () => {
                toast.show({ tone: "success", title: s.discarded });
                setTarget(null);
              },
            },
          )
        }
      />
    </>
  );
}
