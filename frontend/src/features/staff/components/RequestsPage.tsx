/** S-35 Requests queue → processing panel (suggested units FEFO, reserve, release, issue, reject, edit). */
import { useState, type ReactNode } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Alert,
  Code,
  Badge,
  BloodGroupTag,
  Button,
  ConfirmDialog,
  DataTable,
  Input,
  SegmentedControl,
  SidePanel,
  Skeleton,
  useToast,
  type Column,
} from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useUrlState } from "@/lib/useUrlState";
import { RequestForm } from "@/features/hospital/components/RequestForm";
import { useEditRequest, useIssue, useRejectRequest, useRelease, useRequestDetail, useRequests, useReserve } from "../api";
import type { BloodUnit, HospitalRequestDetail, HospitalRequestRow } from "../types";
import { NeedCell, RequestStatusBadge, UrgencyBadge, dateTime, shortDate } from "./shared";

const DEFAULTS = { status: "open", ordering: "-created_at" }; // newest first: a request that just arrived is on top

export function RequestsPage() {
  const { t, lang } = useI18n();
  const s = t.staff.requests;
  const state = useUrlState(DEFAULTS);
  const requests = useRequests(state.query);
  const code = state.get("code") || null;

  const columns: Column<HospitalRequestRow>[] = [
    { key: "code", header: s.columns.code, render: (r) => <Code>{r.code}</Code> },
    { key: "hospital", header: s.columns.hospital, render: (r) => r.hospital[lang] },
    { key: "need", header: s.columns.need, render: (r) => <NeedCell units={r.units} group={r.blood_group} component={r.component} /> },
    { key: "urgency", header: s.columns.urgency, render: (r) => <UrgencyBadge urgency={r.urgency} /> },
    { key: "received", header: s.columns.received, sortKey: "created_at", render: (r) => dateTime(r.created_at, lang) },
    { key: "needed", header: s.columns.neededBy, sortKey: "needed_by", render: (r) => dateTime(r.needed_by, lang) },
    { key: "reserved", header: s.columns.reserved, align: "end", render: (r) => <span dir="ltr">{formatNumber(r.reserved_count, lang)}/{formatNumber(r.units, lang)}</span> },
    { key: "status", header: s.columns.status, render: (r) => <RequestStatusBadge status={r.status} /> },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={requests.data?.results}
        getRowId={(r) => r.code}
        isLoading={requests.isPending}
        isError={requests.isError}
        onRetry={() => requests.refetch()}
        emptyTitle={s.empty}
        sort={state.sort}
        onSortChange={state.setSort}
        onRowClick={(r) => state.set({ code: r.code, page: state.get("page") || undefined })}
        activeRowId={code}
        pagination={{ page: state.page, pageSize: 20, total: requests.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <SegmentedControl label={t.dashboard.common.status} value={state.get("status") === "open" ? "open" : "all"} onChange={(v) => state.set({ status: v === "open" ? undefined : "all" })} options={[{ value: "open", label: s.open }, { value: "all", label: s.allStatuses }]} />
            <label className="flex min-w-56 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {t.dashboard.common.search}
              <Input type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={state.get("search")} onChange={(e) => state.set({ search: e.target.value })} />
            </label>
          </>
        }
      />
      <ProcessingPanel key={code ?? "closed"} code={code} onClose={() => state.set({ code: undefined, page: state.get("page") || undefined })} />
    </>
  );
}

type Pending = { kind: "reserve" } | { kind: "release"; unit: BloodUnit } | { kind: "issue" } | { kind: "reject" } | null;

function ProcessingPanel({ code, onClose }: { code: string | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const s = t.staff.requests;
  const toast = useToast();
  const detail = useRequestDetail(code);
  const reserve = useReserve();
  const release = useRelease();
  const issue = useIssue();
  const reject = useRejectRequest();
  const edit = useEditRequest();
  const [editing, setEditing] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [pending, setPending] = useState<Pending>(null);
  const r = detail.data;
  const open = r ? ["pending", "partial", "reserved"].includes(r.status) : false;
  const missing = r ? r.units - r.reserved_units.length : 0;

  const mutationFor = { reserve, release, issue, reject };
  const active = pending ? mutationFor[pending.kind] : null;
  const close = () => {
    setPending(null);
    Object.values(mutationFor).forEach((m) => m.reset());
  };
  const done = (title: string) => () => {
    toast.show({ tone: "success", title });
    setSelected([]);
    setPending(null);
  };

  const toggle = (id: number) =>
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : list.length < missing ? [...list, id] : list));

  const dialog = (req: HospitalRequestDetail) => {
    if (!pending) return null;
    const common = { open: true, onClose: close, pending: active?.isPending, error: apiErrorText(t, active?.error) };
    switch (pending.kind) {
      case "reserve":
        return <ConfirmDialog {...common} title={interpolate(s.confirm.reserveTitle, { count: formatNumber(selected.length, lang), code: req.code })} description={s.confirm.reserveText} confirmLabel={interpolate(s.panel.reserveSelected, { count: formatNumber(selected.length, lang) })} onConfirm={() => reserve.mutate({ code: req.code, ids: selected }, { onSuccess: done(s.toasts.reserved) })} />;
      case "release":
        return <ConfirmDialog {...common} title={interpolate(s.confirm.releaseTitle, { unit: pending.unit.unit_number })} description={s.confirm.releaseText} confirmLabel={s.panel.release} onConfirm={() => release.mutate({ code: req.code, ids: [pending.unit.id] }, { onSuccess: done(s.toasts.released) })} />;
      case "issue":
        return <ConfirmDialog {...common} title={interpolate(s.confirm.issueTitle, { count: formatNumber(req.units, lang), hospital: req.hospital[lang] })} description={s.confirm.issueText} confirmLabel={s.panel.issue} onConfirm={() => issue.mutate(req.code, { onSuccess: done(s.toasts.issued) })} />;
      case "reject":
        return <ConfirmDialog {...common} tone="danger" title={interpolate(s.confirm.rejectTitle, { code: req.code })} description={s.confirm.rejectText} confirmLabel={s.panel.reject} reasonLabel={s.panel.rejectReason} onConfirm={(reason) => reject.mutate({ code: req.code, reason }, { onSuccess: done(s.toasts.rejected) })} />;
    }
  };

  const unitRow = (u: BloodUnit, action: ReactNode, exact?: boolean) => (
    <li key={u.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
      <span className="flex items-center gap-3">
        <BloodGroupTag group={u.blood_group} size="sm" />
        <span>
          <span className="block font-semibold" dir="ltr">{u.unit_number}</span>
          <span className="block text-xs text-muted">{t.staff.inventory.columns.expires}: {shortDate(u.expires_on, lang)}</span>
        </span>
        {exact !== undefined && <Badge tone={exact ? "success" : "info"} size="sm">{exact ? s.panel.exact : s.panel.compatible}</Badge>}
      </span>
      {action}
    </li>
  );

  return (
    <SidePanel
      open={code !== null}
      onClose={onClose}
      title={<span dir="ltr">{code}</span>}
      subtitle={r && `${r.hospital[lang]} · ${dateTime(r.needed_by, lang)}`}
      footer={
        r && open && !editing ? (
          <>
            <Button variant="ghost" onClick={() => setPending({ kind: "reject" })}>{s.panel.reject}</Button>
            {r.can_edit && <Button variant="outline" onClick={() => setEditing(true)}>{s.panel.edit}</Button>}
            {r.status === "reserved" ? (
              <Button onClick={() => setPending({ kind: "issue" })} leadingIcon="check">{s.panel.issue}</Button>
            ) : (
              <Button disabled={selected.length === 0} onClick={() => setPending({ kind: "reserve" })}>
                {interpolate(s.panel.reserveSelected, { count: formatNumber(selected.length, lang) })}
              </Button>
            )}
          </>
        ) : undefined
      }
    >
      {!r ? (
        detail.isError ? <Alert tone="danger">{apiErrorText(t, detail.error)}</Alert> : <Skeleton className="h-72" />
      ) : editing ? (
        <>
          <p className="mb-5 text-sm text-muted">{s.panel.editHint}</p>
          <RequestForm
            narrow
            request={r}
            submitLabel={s.panel.save}
            pending={edit.isPending}
            error={edit.error}
            onCancel={() => { setEditing(false); edit.reset(); }}
            onSubmit={(body) =>
              edit.mutate({ code: r.code, body }, {
                onSuccess: () => {
                  setSelected([]);
                  setEditing(false);
                  toast.show({ tone: "success", title: s.toasts.edited });
                },
              })
            }
          />
        </>
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <NeedCell units={r.units} group={r.blood_group} component={r.component} />
            <UrgencyBadge urgency={r.urgency} />
            <RequestStatusBadge status={r.status} />
          </div>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted">{s.panel.patientRef}</dt><dd dir="ltr" className="text-start font-semibold">{r.patient_ref}</dd></div>
            <div><dt className="text-muted">{s.panel.requestedBy}</dt><dd>{r.requested_by ?? (r.source_urgent_code ? interpolate(s.panel.fromUrgent, { code: r.source_urgent_code }) : t.dashboard.common.none)}</dd></div>
            {r.notes && <div className="col-span-2"><dt className="text-muted">{s.panel.notes}</dt><dd>{r.notes}</dd></div>}
            {r.reject_reason && <div className="col-span-2"><dd className="font-semibold text-danger">{interpolate(s.panel.rejectedNote, { reason: r.reject_reason })}</dd></div>}
          </dl>
          <section>
            <h3 className="mb-2 font-semibold text-ink">{s.panel.reserved}</h3>
            {r.reserved_units.length === 0 ? (
              <p className="text-sm text-muted">{s.panel.noReserved}</p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {r.reserved_units.map((u) => unitRow(u, open && <Button size="sm" variant="ghost" onClick={() => setPending({ kind: "release", unit: u })}>{s.panel.release}</Button>))}
              </ul>
            )}
          </section>
          {open && missing > 0 && (
            <section>
              <h3 className="mb-2 font-semibold text-ink">{s.panel.suggested}</h3>
              {r.suggested_units.length === 0 ? (
                <p className="rounded-md bg-warning-soft p-3 text-sm text-warning-strong">{s.panel.noSuggestions}</p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {r.suggested_units.map((u) =>
                    unitRow(
                      u,
                      <input
                        type="checkbox"
                        aria-label={u.unit_number}
                        className={cn("size-5 accent-brand", !selected.includes(u.id) && selected.length >= missing && "opacity-40")}
                        checked={selected.includes(u.id)}
                        disabled={!selected.includes(u.id) && selected.length >= missing}
                        onChange={() => toggle(u.id)}
                      />,
                      u.blood_group === r.blood_group,
                    ),
                  )}
                </ul>
              )}
            </section>
          )}
          {dialog(r)}
        </div>
      )}
    </SidePanel>
  );
}
