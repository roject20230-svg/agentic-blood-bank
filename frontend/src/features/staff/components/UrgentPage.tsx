/** S-36 Urgent requests review: call the hospital, verify (FR-46) or reject; then process. */
import { useState } from "react";
import { Link } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Button, ConfirmDialog, DataTable, SegmentedControl, useToast, type Column } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useUrlState } from "@/lib/useUrlState";
import { useRejectUrgent, useUrgent, useVerifyUrgent } from "../api";
import type { UrgentStaffRow } from "../types";
import { NeedCell, StageBadge, UrgencyBadge, dateTime } from "./shared";

const DEFAULTS = { open: "1" };

export function UrgentPage() {
  const { t, lang } = useI18n();
  const s = t.staff.urgent;
  const dash = useDashPath();
  const toast = useToast();
  const state = useUrlState(DEFAULTS);
  const urgent = useUrgent(state.query);
  const verify = useVerifyUrgent();
  const reject = useRejectUrgent();
  const [pending, setPending] = useState<{ kind: "verify" | "reject"; row: UrgentStaffRow } | null>(null);

  const columns: Column<UrgentStaffRow>[] = [
    { key: "code", header: s.columns.code, render: (r) => <span className="font-semibold" dir="ltr">{r.code}</span> },
    { key: "hospital", header: s.columns.hospital, render: (r) => <span>{r.hospital[lang]}<span className="block text-xs text-muted">{r.ward}</span></span> },
    { key: "need", header: s.columns.need, render: (r) => <span className="flex flex-col gap-1"><NeedCell units={r.units} group={r.blood_group} component={r.component} /><UrgencyBadge urgency={r.urgency} /></span> },
    { key: "needed", header: s.columns.neededBy, render: (r) => dateTime(r.needed_by, lang) },
    {
      key: "contact",
      header: s.columns.contact,
      render: (r) => (
        <span>
          {r.contact_name}
          <a href={`tel:${r.contact_phone}`} className="block text-sm font-semibold text-brand hover:text-brand-deep" dir="ltr">
            {r.contact_phone}
          </a>
        </span>
      ),
    },
    { key: "stage", header: s.columns.stage, render: (r) => <StageBadge stage={r.stage} rejected={r.rejected} /> },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (r) =>
        r.rejected ? null : r.stage === "received" ? (
          <span className="inline-flex gap-2">
            <Button size="sm" onClick={() => setPending({ kind: "verify", row: r })}>{s.verify}</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending({ kind: "reject", row: r })}>{s.reject}</Button>
          </span>
        ) : (
          r.hospital_request_code && (
            <Link to={`${dash(STAFF_PATHS.requests)}?status=all&code=${r.hospital_request_code}`} className="rounded-sm px-2 py-1 text-sm font-semibold text-brand hover:bg-blush">
              {s.process}
            </Link>
          )
        ),
    },
  ];

  const close = () => {
    setPending(null);
    verify.reset();
    reject.reset();
  };

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={urgent.data?.results}
        getRowId={(r) => r.code}
        isLoading={urgent.isPending}
        isError={urgent.isError}
        onRetry={() => urgent.refetch()}
        emptyTitle={s.empty}
        pagination={{ page: state.page, pageSize: 20, total: urgent.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={<SegmentedControl label={t.dashboard.common.status} value={state.get("open") === "1" ? "open" : "all"} onChange={(v) => state.set({ open: v === "open" ? undefined : "0" })} options={[{ value: "open", label: s.openOnly }, { value: "all", label: s.all }]} />}
      />
      {pending?.kind === "verify" && (
        <ConfirmDialog
          open
          onClose={close}
          title={interpolate(s.confirmVerifyTitle, { code: pending.row.code })}
          description={interpolate(s.confirmVerifyText, { hospital: pending.row.hospital[lang] })}
          confirmLabel={s.verify}
          pending={verify.isPending}
          error={apiErrorText(t, verify.error)}
          onConfirm={() => verify.mutate(pending.row.code, { onSuccess: () => { toast.show({ tone: "success", title: s.verified }); close(); } })}
        />
      )}
      {pending?.kind === "reject" && (
        <ConfirmDialog
          open
          onClose={close}
          tone="danger"
          title={interpolate(s.confirmRejectTitle, { code: pending.row.code })}
          confirmLabel={s.reject}
          reasonLabel={s.rejectReason}
          pending={reject.isPending}
          error={apiErrorText(t, reject.error)}
          onConfirm={(note) => reject.mutate({ code: pending.row.code, note }, { onSuccess: () => { toast.show({ tone: "success", title: s.rejected }); close(); } })}
        />
      )}
    </>
  );
}
