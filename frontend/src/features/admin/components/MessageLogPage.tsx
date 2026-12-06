/** S-56 Message log: every WhatsApp / email message, with its status (demo mode: logged, never sent). */
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Badge, Code, DataTable, SelectField, TextField, type BadgeTone, type Column } from "@/design-system";
import { dateTime } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useMessageLog } from "../api";
import type { MessageRow, MessageStatus } from "../types";

const STATUSES: MessageStatus[] = ["queued", "sent", "logged", "failed"];
const TONE: Record<MessageStatus, BadgeTone> = { queued: "info", sent: "success", logged: "neutral", failed: "danger" };

export function MessageLogPage() {
  const { t, lang } = useI18n();
  const s = t.admin.messages;
  const state = useUrlState({});
  const log = useMessageLog(state.query);
  const data = log.data;

  const columns: Column<MessageRow>[] = [
    { key: "at", header: s.columns.at, render: (r) => <span className="whitespace-nowrap">{dateTime(r.created_at, lang)}</span> },
    { key: "donor", header: s.columns.donor, render: (r) => <Code>{r.donor_code}</Code> },
    { key: "channel", header: s.columns.channel, render: (r) => s.channels[r.channel] },
    { key: "campaign", header: s.columns.campaign, render: (r) => (r.campaign_group ? interpolate(s.campaign, { group: r.campaign_group }) : t.dashboard.common.none) },
    { key: "status", header: s.columns.status, render: (r) => <Badge tone={TONE[r.status]} dot>{s.statuses[r.status]}</Badge> },
    { key: "message", header: s.columns.message, render: (r) => <p className="line-clamp-2 max-w-md text-xs text-muted" dir="auto">{r.body}</p> },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {data?.demo_mode && <Alert tone="info" className="mb-4">{s.demo}</Alert>}
      {data && (
        <ul className="mb-4 flex flex-wrap gap-2" aria-label={s.status}>
          {STATUSES.map((status) => (
            <li key={status}>
              <Badge tone={TONE[status]}>{s.statuses[status]}: {formatNumber(data.counts[status] ?? 0, lang)}</Badge>
            </li>
          ))}
        </ul>
      )}
      <DataTable
        caption={s.title}
        columns={columns}
        rows={data?.results}
        getRowId={(r) => String(r.id)}
        isLoading={log.isPending}
        isError={log.isError}
        onRetry={() => log.refetch()}
        emptyTitle={s.empty}
        pagination={{ page: state.page, pageSize: 20, total: data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <SelectField label={s.status} value={state.get("status")} onChange={(e) => state.set({ status: e.target.value })} placeholder={s.allStatuses} options={STATUSES.map((v) => ({ value: v, label: s.statuses[v] }))} />
            <SelectField label={s.channel} value={state.get("channel")} onChange={(e) => state.set({ channel: e.target.value })} placeholder={s.allChannels} options={(["whatsapp", "email"] as const).map((v) => ({ value: v, label: s.channels[v] }))} />
            <TextField type="date" dir="ltr" label={t.admin.audit.from} value={state.get("date_from")} onChange={(e) => state.set({ date_from: e.target.value })} fieldClassName="w-44" />
            <TextField type="date" dir="ltr" label={t.admin.audit.to} value={state.get("date_to")} onChange={(e) => state.set({ date_to: e.target.value })} fieldClassName="w-44" />
          </>
        }
      />
    </>
  );
}
