/** S-38 Outreach approvals: proposed donor messages wait for a human (FR-34); while autonomy is on,
 * shortage alerts are sent by the agents within the admin limits and show here for review (FR-60). */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  BLOOD_GROUPS,
  Badge,
  BloodGroupTag,
  Button,
  ConfirmDialog,
  DataTable,
  SegmentedControl,
  SelectField,
  SidePanel,
  Skeleton,
  useToast,
  type BloodGroup,
  type Column,
} from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { governorateById } from "@/lib/reference/governorates";
import { useUrlState } from "@/lib/useUrlState";
import { useApprove, useCampaign, useOutreach, usePropose, useRejectCampaign } from "../api";
import type { Campaign, CampaignStatus } from "../types";
import { dateTime } from "./shared";

const DEFAULTS = { status: "draft" };
const TONES: Record<CampaignStatus, "warning" | "success" | "neutral"> = { draft: "warning", approved: "success", rejected: "neutral" };

export function OutreachPage() {
  const { t, lang } = useI18n();
  const s = t.staff.outreach;
  const toast = useToast();
  const state = useUrlState(DEFAULTS);
  const list = useOutreach(state.query);
  const propose = usePropose();
  const [proposing, setProposing] = useState(false);
  const [group, setGroup] = useState<BloodGroup | "">("");
  const openId = state.get("id") ? Number(state.get("id")) : null;

  const columns: Column<Campaign>[] = [
    { key: "kind", header: s.columns.kind, render: (c) => <Badge tone={c.kind === "urgent_alert" ? "danger" : "warning"} size="sm">{s.kinds[c.kind]}</Badge> },
    { key: "group", header: s.columns.group, render: (c) => <BloodGroupTag group={c.blood_group} size="sm" /> },
    { key: "reason", header: s.columns.reason, render: (c) => c.reason[lang] },
    { key: "recipients", header: s.columns.recipients, align: "end", render: (c) => formatNumber(c.recipient_count, lang) },
    {
      key: "by",
      header: s.columns.proposedBy,
      render: (c) =>
        c.auto_sent ? (
          <span className="inline-flex flex-col gap-1">
            {s.proposers[c.proposed_by]}
            <Badge tone="danger">{t.agents.page.autoSentBadge}</Badge>
          </span>
        ) : (
          s.proposers[c.proposed_by]
        ),
    },
    { key: "status", header: s.columns.status, render: (c) => <Badge tone={TONES[c.status]} size="sm" dot>{s.statuses[c.status]}</Badge> },
    { key: "created", header: s.columns.created, render: (c) => dateTime(c.created_at, lang) },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} actions={<Button leadingIcon="plus" onClick={() => setProposing(true)}>{s.propose}</Button>} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={list.data?.results}
        getRowId={(c) => c.id}
        isLoading={list.isPending}
        isError={list.isError}
        onRetry={() => list.refetch()}
        emptyTitle={s.empty}
        onRowClick={(c) => state.set({ id: String(c.id), page: state.get("page") || undefined })}
        activeRowId={openId}
        pagination={{ page: state.page, pageSize: 20, total: list.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={<SegmentedControl label={t.dashboard.common.status} value={state.get("status") as CampaignStatus} onChange={(v) => state.set({ status: v === "draft" ? undefined : v })} options={[{ value: "draft", label: s.drafts }, { value: "approved", label: s.approved }, { value: "rejected", label: s.rejected }]} />}
      />
      <CampaignPanel id={openId} onClose={() => state.set({ id: undefined, page: state.get("page") || undefined })} />
      <ConfirmDialog
        open={proposing}
        onClose={() => { setProposing(false); propose.reset(); }}
        title={s.proposeTitle}
        description={s.proposeText}
        confirmLabel={s.propose}
        pending={propose.isPending}
        error={apiErrorText(t, propose.error)}
        onConfirm={() =>
          group &&
          propose.mutate(group, {
            onSuccess: (c) => {
              toast.show({ tone: "success", title: s.proposed });
              setProposing(false);
              state.set({ status: undefined, id: String(c.id) });
            },
          })
        }
      >
        <SelectField label={s.columns.group} required placeholder="—" value={group} onChange={(e) => setGroup(e.target.value as BloodGroup)} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") }))} />
      </ConfirmDialog>
    </>
  );
}

function CampaignPanel({ id, onClose }: { id: number | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const s = t.staff.outreach;
  const toast = useToast();
  const detail = useCampaign(id);
  const approve = useApprove();
  const reject = useRejectCampaign();
  const [pending, setPending] = useState<"approve" | "reject" | null>(null);
  const c = detail.data;
  const close = () => { setPending(null); approve.reset(); reject.reset(); };

  return (
    <SidePanel
      open={id !== null}
      onClose={onClose}
      title={c ? `${s.kinds[c.kind]} · ${c.blood_group.replace("-", "−")}` : "…"}
      subtitle={c?.reason[lang]}
      footer={
        c?.status === "draft" ? (
          <>
            <Button variant="ghost" onClick={() => setPending("reject")}>{s.panel.reject}</Button>
            <Button leadingIcon="check" disabled={c.recipient_count === 0} onClick={() => setPending("approve")}>
              {interpolate(s.panel.approve, { count: formatNumber(c.recipient_count, lang) })}
            </Button>
          </>
        ) : undefined
      }
    >
      {!c ? (
        <Skeleton className="h-72" />
      ) : (
        <div className="flex flex-col gap-6">
          {c.status !== "draft" && c.decided_by && (
            <p className="text-sm text-muted">{interpolate(s.panel.decided, { name: c.decided_by })}{c.reject_reason && ` — ${c.reject_reason}`}</p>
          )}
          <section>
            <h3 className="mb-2 font-semibold text-ink">{s.panel.message}</h3>
            <div className="grid gap-3">
              <blockquote className="rounded-md border border-border bg-page p-4 text-sm" lang="en" dir="ltr">
                <span className="mb-1 block text-xs font-bold text-muted">{s.panel.messageEn}</span>
                {c.message.en}
              </blockquote>
              <blockquote className="rounded-md border border-border bg-page p-4 text-sm" lang="ar" dir="rtl">
                <span className="mb-1 block text-xs font-bold text-muted">{s.panel.messageAr}</span>
                {c.message.ar}
              </blockquote>
            </div>
          </section>
          <section>
            <h3 className="mb-2 font-semibold text-ink">{interpolate(s.panel.recipients, { count: formatNumber(c.recipient_count, lang) })}</h3>
            <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
              {c.recipients.map((r) => (
                <li key={r.donor_code} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span>
                    <span className="font-semibold text-ink">{r.first_name}</span>{" "}
                    <span className="text-muted" dir="ltr">{r.donor_code}</span>
                    <span className="block text-xs text-muted">{governorateById(r.governorate)?.name[lang]} · {r.channel === "whatsapp" ? t.donor.fields.whatsapp : t.donor.fields.emailChannel}</span>
                  </span>
                  <BloodGroupTag group={r.blood_group} size="sm" />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      {c && pending === "approve" && (
        <ConfirmDialog open onClose={close} title={interpolate(s.confirmApproveTitle, { count: formatNumber(c.recipient_count, lang) })} description={s.confirmApproveText} confirmLabel={interpolate(s.panel.approve, { count: formatNumber(c.recipient_count, lang) })} pending={approve.isPending} error={apiErrorText(t, approve.error)}
          onConfirm={() => approve.mutate(c.id, { onSuccess: ({ queued }) => { toast.show({ tone: "success", title: interpolate(s.approvedToast, { count: formatNumber(queued, lang) }) }); close(); } })} />
      )}
      {c && pending === "reject" && (
        <ConfirmDialog open onClose={close} tone="danger" title={s.confirmRejectTitle} confirmLabel={s.panel.reject} reasonLabel={s.panel.rejectReason} pending={reject.isPending} error={apiErrorText(t, reject.error)}
          onConfirm={(reason) => reject.mutate({ id: c.id, reason }, { onSuccess: () => { toast.show({ tone: "success", title: s.rejectedToast }); close(); } })} />
      )}
    </SidePanel>
  );
}
