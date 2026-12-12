/**
 * S-58 Team access requests (admin, FR-02b).
 * Step 1: call the workplace's OFFICIAL number shown here (from our records, never the number the
 * person typed) and record who confirmed; doctors' licences are checked on the syndicate site.
 * Step 2: approve (creates the account + emails a one-time password link) or reject with a reason.
 */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Code,
  ConfirmDialog,
  DataTable,
  Icon,
  SidePanel,
  Tabs,
  TextareaField,
  TextField,
  useToast,
  type Column,
} from "@/design-system";
import { dateTime } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { useAccessRequest, useAccessRequests, useApproveAccessRequest, useRejectAccessRequest, useVerifyAccessRequest } from "../api";
import type { AccessRequestDetail, AccessRequestRow, AccessStatus } from "../types";

type Tab = AccessStatus | "all";
const TABS: Tab[] = ["pending", "verified", "approved", "rejected", "all"];
const TONE: Record<AccessStatus, "warning" | "info" | "success" | "neutral"> = {
  pending: "warning",
  verified: "info",
  approved: "success",
  rejected: "neutral",
};

function errorText(t: ReturnType<typeof useI18n>["t"], error: unknown): string {
  if (error instanceof ApiError && error.code === "four_eyes") return t.teamAccess.admin.fourEyes;
  return apiErrorText(t, error) ?? "";
}

export function AccessRequestsPage() {
  const { t, lang } = useI18n();
  const s = t.teamAccess.admin;
  const [tab, setTab] = useState<Tab>("pending");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  const list = useAccessRequests(tab === "all" ? "" : tab, page);

  const workplace = (r: AccessRequestRow) => (r.hospital ? (lang === "ar" ? r.hospital.name_ar : r.hospital.name_en) : s.thisBloodBank);
  const columns: Column<AccessRequestRow>[] = [
    {
      key: "name",
      header: s.columns.name,
      render: (r) => (
        <span>
          <span className="block font-semibold text-ink">{r.full_name}</span>
          <span className="block text-xs text-muted">{r.job_title}</span>
        </span>
      ),
    },
    { key: "role", header: s.columns.role, render: (r) => s.roles[r.role] },
    { key: "workplace", header: s.columns.workplace, render: workplace },
    {
      key: "email",
      header: s.columns.email,
      render: (r) => (
        <span className="flex flex-col gap-1">
          <span dir="ltr" className="text-sm">{r.work_email}</span>
          {r.personal_email && <Badge tone="warning">{s.personalEmail}</Badge>}
        </span>
      ),
    },
    { key: "status", header: s.columns.status, render: (r) => <Badge tone={TONE[r.status]} dot>{s.status[r.status]}</Badge> },
    { key: "date", header: s.columns.date, render: (r) => dateTime(r.created_at, lang) },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (r) => (
        <Button size="sm" variant="ghost" onClick={() => setOpen(r.code)}>
          {s.open}
        </Button>
      ),
    },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Tabs
        label={s.title}
        value={tab}
        onChange={(v) => {
          setTab(v);
          setPage(1);
        }}
        tabs={TABS.map((v) => ({ value: v, label: s.tabs[v] }))}
      >
        <DataTable
          caption={s.title}
          columns={columns}
          rows={list.data?.results}
          getRowId={(r) => r.code}
          isLoading={list.isPending}
          isError={list.isError}
          onRetry={() => list.refetch()}
          emptyTitle={s.tabs[tab]}
          pagination={{ page, pageSize: 20, total: list.data?.count ?? 0, onPageChange: setPage }}
        />
      </Tabs>
      {open && <RequestPanel code={open} workplaceOf={workplace} onClose={() => setOpen(null)} />}
    </>
  );
}

function RequestPanel({ code, workplaceOf, onClose }: { code: string; workplaceOf: (r: AccessRequestRow) => string; onClose: () => void }) {
  const { t } = useI18n();
  const s = t.teamAccess.admin;
  const detail = useAccessRequest(code);
  const r = detail.data;
  return (
    <SidePanel open onClose={onClose} title={r?.full_name ?? code} subtitle={<Code>{code}</Code>}>
      {!r ? (
        detail.isError ? <Alert tone="danger">{apiErrorText(t, detail.error)}</Alert> : null
      ) : (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">{s.columns.role}</dt>
            <dd className="font-semibold text-ink">{s.roles[r.role]}</dd>
            <dt className="text-muted">{s.columns.workplace}</dt>
            <dd className="font-semibold text-ink">{workplaceOf(r)}</dd>
            <dt className="text-muted">{s.jobTitle}</dt>
            <dd>{r.job_title}</dd>
            <dt className="text-muted">{s.department}</dt>
            <dd>{r.department || s.none}</dd>
            <dt className="text-muted">{s.columns.email}</dt>
            <dd dir="ltr" className="text-start">
              {r.work_email} {r.personal_email && <Badge tone="warning">{s.personalEmail}</Badge>}
            </dd>
            <dt className="text-muted">{s.typedPhone}</dt>
            <dd dir="ltr" className="text-start text-muted">{r.work_phone}</dd>
            <dt className="text-muted">{s.licence}</dt>
            <dd dir="ltr" className="text-start">{r.licence_number || s.none}</dd>
          </dl>
          {r.status === "pending" && <VerifyStep request={r} />}
          {r.status === "verified" && <ApproveStep request={r} onDone={onClose} />}
          {r.status === "approved" && <Alert tone="success">{interpolate(s.closedApproved, { name: r.decided_by, username: r.account_username })}</Alert>}
          {r.status === "rejected" && <Alert tone="info">{interpolate(s.closedRejected, { name: r.decided_by, reason: r.rejection_reason })}</Alert>}
        </div>
      )}
    </SidePanel>
  );
}

function VerifyStep({ request }: { request: AccessRequestDetail }) {
  const { t } = useI18n();
  const s = t.teamAccess.admin;
  const toast = useToast();
  const verify = useVerifyAccessRequest();
  const [who, setWho] = useState("");
  const [title, setTitle] = useState("");
  const [licence, setLicence] = useState(false);
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const needsLicence = Boolean(request.licence_number);
  const ready = who.trim() && title.trim() && (!needsLicence || licence);

  const confirm = () => {
    setTried(true);
    if (!ready) return;
    verify.mutate(
      { code: request.code, confirmed: true, confirmed_by_name: who, confirmed_by_title: title, licence_checked: licence, notes },
      { onSuccess: () => toast.show({ tone: "success", title: s.verified }) },
    );
  };

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-semibold text-ink">{s.step1}</h3>
      {request.official_phone ? (
        <div className="rounded-md bg-page p-4">
          <p className="text-sm text-muted">{s.callThis}</p>
          <p className="flex items-center gap-2 text-h4 font-bold text-brand-deep" dir="ltr">
            <Icon name="phone" size={20} />
            <a href={`tel:${request.official_phone}`}>{request.official_phone}</a>
          </p>
          <p className="mt-2 text-sm text-muted">{s.callWhy}</p>
        </div>
      ) : (
        <Alert tone="warning">{s.noOfficialPhone}</Alert>
      )}
      <TextField label={s.confirmedByName} required value={who} onChange={(e) => setWho(e.target.value)} error={tried && !who.trim() ? t.validation.required : undefined} />
      <TextField label={s.confirmedByTitle} required value={title} onChange={(e) => setTitle(e.target.value)} error={tried && !title.trim() ? t.validation.required : undefined} />
      {needsLicence && (
        <div className="flex flex-col gap-1">
          <Checkbox label={s.licenceCheck} checked={licence} onChange={(e) => setLicence(e.target.checked)} error={tried && !licence ? t.validation.required : undefined} />
          <a href={request.licence_lookup_url} target="_blank" rel="noopener noreferrer" className="ms-8 inline-flex items-center gap-1 text-sm font-semibold text-brand">
            {s.licenceLink} <Icon name="external-link" size={14} />
          </a>
        </div>
      )}
      <TextareaField label={s.notes} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      {verify.isError && <Alert tone="danger">{errorText(t, verify.error)}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button leadingIcon="check" disabled={!request.official_phone} loading={verify.isPending} onClick={confirm}>
          {s.confirm}
        </Button>
        <Button variant="danger" disabled={!request.official_phone} onClick={() => setRefusing(true)}>
          {s.notConfirmed}
        </Button>
      </div>
      <ConfirmDialog
        open={refusing}
        onClose={() => setRefusing(false)}
        onConfirm={() =>
          verify.mutate(
            { code: request.code, confirmed: false, notes },
            {
              onSuccess: () => {
                setRefusing(false);
                toast.show({ tone: "success", title: s.rejected });
              },
            },
          )
        }
        title={s.notConfirmedTitle}
        description={s.notConfirmedText}
        confirmLabel={s.reject}
        tone="danger"
        pending={verify.isPending}
      />
    </section>
  );
}

function ApproveStep({ request, onDone }: { request: AccessRequestDetail; onDone: () => void }) {
  const { t } = useI18n();
  const s = t.teamAccess.admin;
  const toast = useToast();
  const approve = useApproveAccessRequest();
  const reject = useRejectAccessRequest();
  const suggested = (request.work_email.split("@")[0] ?? "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 30);
  const [username, setUsername] = useState(suggested);
  const [rejecting, setRejecting] = useState(false);
  const valid = /^[A-Za-z0-9_.-]{3,30}$/.test(username);

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border p-4">
      <h3 className="font-semibold text-ink">{s.step2}</h3>
      <Alert tone="success">
        {interpolate(s.verifiedBy, {
          name: request.verified_by,
          who: request.confirmed_by_name,
          title: request.confirmed_by_title,
          number: request.official_phone_called,
        })}
      </Alert>
      <TextField label={s.username} required dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} error={username && !valid ? t.validation.required : undefined} hint={s.approveHint} />
      {approve.isError && <Alert tone="danger">{errorText(t, approve.error)}</Alert>}
      <div className="flex flex-wrap gap-3">
        <Button
          leadingIcon="check"
          disabled={!valid}
          loading={approve.isPending}
          onClick={() =>
            approve.mutate(
              { code: request.code, username },
              {
                onSuccess: () => {
                  toast.show({ tone: "success", title: interpolate(s.approved, { username }) });
                  onDone();
                },
              },
            )
          }
        >
          {s.approve}
        </Button>
        <Button variant="danger" onClick={() => setRejecting(true)}>
          {s.reject}
        </Button>
      </div>
      <ConfirmDialog
        open={rejecting}
        onClose={() => setRejecting(false)}
        onConfirm={(reason) =>
          reject.mutate(
            { code: request.code, reason },
            {
              onSuccess: () => {
                setRejecting(false);
                toast.show({ tone: "success", title: s.rejected });
                onDone();
              },
            },
          )
        }
        title={s.rejectTitle}
        confirmLabel={s.reject}
        tone="danger"
        reasonLabel={s.rejectReason}
        pending={reject.isPending}
        error={reject.isError ? errorText(t, reject.error) : null}
      />
    </section>
  );
}
