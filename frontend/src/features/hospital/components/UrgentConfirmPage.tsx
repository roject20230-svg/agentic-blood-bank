/**
 * S-23 Confirm urgent requests (FR-45/FR-46): public urgent requests that name
 * this hospital. Confirm → verified, staff prepare units; donors are alerted only
 * for confirmed requests the blood bank has verified (automatically while agent autonomy
 * is on, FR-60; otherwise after staff approve the alert). Reject needs a reason.
 */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Badge, Button, Card, ConfirmDialog, EmptyState, SegmentedControl, Skeleton, useToast } from "@/design-system";
import { NeedCell, StageBadge, UrgencyBadge, dateTime } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useUrlState } from "@/lib/useUrlState";
import { useConfirmUrgent, useHospitalUrgent, useRejectUrgent } from "../api";
import type { HospitalUrgent } from "../types";

type Pending = { kind: "confirm" | "reject"; request: HospitalUrgent } | null;

export function UrgentConfirmPage() {
  const { t, lang } = useI18n();
  const s = t.hospital.urgent;
  const toast = useToast();
  const state = useUrlState({ pending: "1" });
  const list = useHospitalUrgent(state.query);
  const confirm = useConfirmUrgent();
  const reject = useRejectUrgent();
  const [pending, setPending] = useState<Pending>(null);
  const active = pending?.kind === "reject" ? reject : confirm;

  const close = () => {
    setPending(null);
    confirm.reset();
    reject.reset();
  };
  const done = (title: string) => () => {
    setPending(null);
    toast.show({ tone: "success", title });
  };

  return (
    <>
      <PageHeading
        title={s.title}
        lead={s.lead}
        actions={
          <SegmentedControl
            label={t.dashboard.common.status}
            hideLabel
            value={state.get("pending") === "1" ? "pending" : "all"}
            onChange={(v) => state.set({ pending: v === "pending" ? undefined : "0" })}
            options={[{ value: "pending", label: s.pendingOnly }, { value: "all", label: s.all }]}
          />
        }
      />
      {list.isPending ? (
        <Skeleton className="h-48" />
      ) : !list.data?.results.length ? (
        <EmptyState icon="check" title={s.empty} />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {list.data.results.map((r) => (
            <li key={r.code}>
              <Card className="flex h-full flex-col gap-4 transition-shadow hover:shadow-raised">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-ink" dir="ltr">{r.code}</p>
                    <p className="text-sm text-muted">{interpolate(s.received, { time: dateTime(r.created_at, lang) })}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <UrgencyBadge urgency={r.urgency} />
                    {r.confirmed ? <Badge tone="success" size="sm" dot>{s.confirmed}</Badge> : <StageBadge stage={r.stage} rejected={r.rejected} />}
                  </div>
                </div>
                <NeedCell units={r.units} group={r.blood_group} component={r.component} />
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div><dt className="text-muted">{s.ward}</dt><dd className="font-semibold">{r.ward}</dd></div>
                  <div><dt className="text-muted">{t.hospital.detail.fileNo}</dt><dd className="font-semibold" dir="ltr">{r.patient_ref}</dd></div>
                  <div><dt className="text-muted">{s.contact}</dt><dd className="font-semibold">{r.contact_name}</dd></div>
                  <div><dt className="text-muted">{t.dashboard.common.neededBy}</dt><dd className="font-semibold">{dateTime(r.needed_by, lang)}</dd></div>
                </dl>
                {!r.confirmed && !r.rejected && r.stage !== "delivered" && (
                  <div className="mt-auto flex flex-wrap gap-3">
                    <Button leadingIcon="check" onClick={() => setPending({ kind: "confirm", request: r })}>{s.confirm}</Button>
                    <Button variant="outline" onClick={() => setPending({ kind: "reject", request: r })}>{s.reject}</Button>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
      {pending && (
        <ConfirmDialog
          open
          onClose={close}
          tone={pending.kind === "reject" ? "danger" : "primary"}
          title={interpolate(pending.kind === "reject" ? s.rejectTitle : s.confirmTitle, { code: pending.request.code })}
          description={pending.kind === "reject" ? s.rejectText : s.confirmText}
          confirmLabel={pending.kind === "reject" ? s.reject : s.confirm}
          reasonLabel={pending.kind === "reject" ? s.reason : undefined}
          pending={active.isPending}
          error={apiErrorText(t, active.error)}
          onConfirm={(reason) =>
            pending.kind === "reject"
              ? reject.mutate({ code: pending.request.code, reason }, { onSuccess: done(s.rejectedToast) })
              : confirm.mutate(pending.request.code, { onSuccess: done(s.confirmedToast) })
          }
        />
      )}
    </>
  );
}
