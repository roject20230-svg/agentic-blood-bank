/** S-22 Request detail: summary, units reserved / issued, status timeline; edit or cancel while waiting. FR-26/FR-28. */
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { HOSPITAL_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Alert, BloodGroupTag, Button, Card, CardTitle, ConfirmDialog, Icon, Skeleton, useToast } from "@/design-system";
import { NeedCell, RequestStatusBadge, UnitStatusBadge, UrgencyBadge, dateTime, shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { cn } from "@/lib/cn";
import { useCancelRequest, useEditRequest, useOwnRequest } from "../api";
import { timelineTone } from "../logic";
import { RequestForm } from "./RequestForm";

const DOT = { success: "bg-success", danger: "bg-danger", brand: "bg-brand", neutral: "bg-border-strong" } as const;

export function RequestDetailPage() {
  const { t, lang } = useI18n();
  const s = t.hospital.detail;
  const { code = "" } = useParams();
  const dash = useDashPath();
  const toast = useToast();
  const detail = useOwnRequest(code);
  const cancel = useCancelRequest();
  const edit = useEditRequest();
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const r = detail.data;

  return (
    <>
      <Link to={dash(HOSPITAL_PATHS.requests)} className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-deep">
        <Icon name="arrow-left" size={16} className="rtl:rotate-180" />
        {s.back}
      </Link>
      <PageHeading
        title={interpolate(s.title, { code })}
        actions={
          !editing && (
            <>
              {r?.can_edit && <Button onClick={() => setEditing(true)}>{s.edit}</Button>}
              {r?.can_cancel && <Button variant="outline" onClick={() => setConfirming(true)}>{s.cancel}</Button>}
            </>
          )
        }
      />
      {detail.isError && <Alert tone="danger">{apiErrorText(t, detail.error)}</Alert>}
      {!r ? (
        !detail.isError && <Skeleton className="h-80" />
      ) : editing ? (
        <Card className="max-w-3xl">
          <p className="mb-5 text-sm text-muted">{s.editHint}</p>
          <RequestForm
            request={r}
            submitLabel={s.save}
            pending={edit.isPending}
            error={edit.error}
            onCancel={() => { setEditing(false); edit.reset(); }}
            onSubmit={(body) =>
              edit.mutate({ code, body }, {
                onSuccess: () => {
                  setEditing(false);
                  toast.show({ tone: "success", title: s.saved });
                },
              })
            }
          />
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1.3fr_1fr]">
          <div className="flex flex-col gap-6">
            <Card>
              <CardTitle as="h2">{s.summary}</CardTitle>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <NeedCell units={r.units} group={r.blood_group} component={r.component} />
                <UrgencyBadge urgency={r.urgency} />
                <RequestStatusBadge status={r.status} />
              </div>
              <dl className="mt-5 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                <div><dt className="text-muted">{s.fileNo}</dt><dd dir="ltr" className="text-start font-semibold">{r.patient_ref}</dd></div>
                <div><dt className="text-muted">{s.neededBy}</dt><dd className="font-semibold">{dateTime(r.needed_by, lang)}</dd></div>
                <div><dt className="text-muted">{s.reserved}</dt><dd className="font-semibold" dir="ltr">{formatNumber(r.reserved_count, lang)}/{formatNumber(r.units, lang)}</dd></div>
                <div><dt className="text-muted">{s.issued}</dt><dd className="font-semibold" dir="ltr">{formatNumber(r.issued_count, lang)}/{formatNumber(r.units, lang)}</dd></div>
              </dl>
              {r.from_urgent && <p className="mt-4 text-sm text-muted">{interpolate(s.fromUrgent, { code: r.from_urgent })}</p>}
              {r.reject_reason && <Alert tone="danger" className="mt-4">{interpolate(s.rejectedReason, { reason: r.reject_reason })}</Alert>}
            </Card>
            <Card padding="none">
              <div className="border-b border-border p-5"><CardTitle as="h2">{s.unitsTitle}</CardTitle></div>
              {r.units_list.length === 0 ? (
                <p className="p-5 text-sm text-muted">{s.noUnits}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {r.units_list.map((u) => (
                    <li key={u.unit_number} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span className="flex items-center gap-3">
                        <BloodGroupTag group={u.blood_group} size="sm" />
                        <span>
                          <span className="block font-semibold" dir="ltr">{u.unit_number}</span>
                          <span className="block text-xs text-muted">{interpolate(s.expires, { date: shortDate(u.expires_on, lang) })}</span>
                        </span>
                      </span>
                      <UnitStatusBadge status={u.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
          <Card>
            <CardTitle as="h2">{s.timeline}</CardTitle>
            <ol className="mt-5 flex flex-col">
              {r.timeline.map((item, index) => (
                <li key={`${item.event}-${item.at}`} className="relative flex gap-4 pb-6 last:pb-0">
                  {index < r.timeline.length - 1 && <span aria-hidden="true" className="absolute start-[7px] top-5 bottom-0 w-0.5 bg-border" />}
                  <span aria-hidden="true" className={cn("mt-1 size-4 shrink-0 rounded-full ring-4 ring-surface", DOT[timelineTone(item.event)])} />
                  <span>
                    <span className="block font-semibold text-ink">{s.events[item.event]}</span>
                    <span className="block text-sm text-muted">{dateTime(item.at, lang)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={confirming}
        onClose={() => { setConfirming(false); cancel.reset(); }}
        tone="danger"
        title={interpolate(s.cancelTitle, { code })}
        description={s.cancelText}
        confirmLabel={s.cancel}
        pending={cancel.isPending}
        error={apiErrorText(t, cancel.error)}
        onConfirm={() =>
          cancel.mutate(code, {
            onSuccess: () => {
              setConfirming(false);
              toast.show({ tone: "success", title: s.cancelled });
            },
          })
        }
      />
    </>
  );
}
