/** S-37 Mobile units: van registry + QR codes, visit schedule, and van reports review (FR-41–44). */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Code,
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  Modal,
  QrCode,
  SegmentedControl,
  SelectField,
  Tabs,
  TextField,
  useToast,
  type Column,
} from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { toIsoDay } from "@/lib/dates";
import { GOVERNORATES, governorateById } from "@/lib/reference/governorates";
import { useUrlState } from "@/lib/useUrlState";
import { useDeleteVisit, useMobileUnits, useReports, useReviewReport, useSaveUnit, useSaveVisit, useVisits } from "../api";
import { DemoBadge } from "@/features/where-to-donate";
import type { MobileUnit, UnitVisit, VanReport, VanReportStatus } from "../types";
import { dateTime, shortDate } from "./shared";

type Tab = "units" | "schedule" | "reports";

export function MobileUnitsPage() {
  const { t } = useI18n();
  const s = t.staff.mobile;
  const state = useUrlState();
  const tab = (["units", "schedule", "reports"].includes(state.get("tab")) ? state.get("tab") : "units") as Tab;
  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Tabs
        label={s.title}
        value={tab}
        onChange={(v) => state.set({ tab: v === "units" ? undefined : v, status: undefined })}
        tabs={[
          { value: "units", label: s.tabs.units },
          { value: "schedule", label: s.tabs.schedule },
          { value: "reports", label: s.tabs.reports },
        ]}
      >
        {tab === "units" && <UnitsTab />}
        {tab === "schedule" && <ScheduleTab />}
        {tab === "reports" && <ReportsTab />}
      </Tabs>
    </>
  );
}

/* ---------- Vans & QR ---------- */

function UnitsTab() {
  const { t, lang } = useI18n();
  const s = t.staff.mobile.units;
  const units = useMobileUnits();
  const [editing, setEditing] = useState<MobileUnit | "new" | null>(null);
  const [qrFor, setQrFor] = useState<MobileUnit | null>(null);
  const verifyUrl = (code: string) => `${window.location.origin}/ar/verify-a-van?code=${code}`;

  const columns: Column<MobileUnit>[] = [
    { key: "code", header: s.code, render: (u) => <Code>{u.code}</Code> },
    { key: "plate", header: s.plate, render: (u) => <span dir="rtl">{u.plate}</span> },
    { key: "leader", header: t.van.verified.team, render: (u) => (lang === "ar" ? u.team_leader_ar : u.team_leader_en) },
    { key: "valid", header: s.validUntil, render: (u) => shortDate(u.registration_valid_until, lang) },
    {
      key: "active",
      header: s.active,
      render: (u) => (
        <span className="inline-flex flex-wrap gap-1.5">
          <Badge tone={u.is_active ? "success" : "neutral"} size="sm" dot>{u.is_active ? t.dashboard.common.yes : t.dashboard.common.no}</Badge>
          {u.is_demo && <DemoBadge />}
        </span>
      ),
    },
    { key: "upcoming", header: s.upcoming, align: "end", render: (u) => formatNumber(u.upcoming_visits, lang) },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (u) => (
        <span className="inline-flex gap-2">
          <Button size="sm" variant="ghost" leadingIcon="qr-code" onClick={() => setQrFor(u)}>{s.qr}</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>{t.dashboard.common.edit}</Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button leadingIcon="plus" onClick={() => setEditing("new")}>{s.add}</Button>
      </div>
      <DataTable caption={t.staff.mobile.tabs.units} columns={columns} rows={units.data} getRowId={(u) => u.code} isLoading={units.isPending} isError={units.isError} onRetry={() => units.refetch()} emptyTitle={s.empty} />
      {editing && <VanForm unit={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      <Modal
        open={qrFor !== null}
        onClose={() => setQrFor(null)}
        title={interpolate(s.qrTitle, { code: qrFor?.code ?? "" })}
        description={s.qrText}
        footer={<Button leadingIcon="external-link" onClick={() => window.print()}>{s.print}</Button>}
      >
        {qrFor && (
          <div className="print-area flex flex-col items-center gap-2 p-4">
            <QrCode value={verifyUrl(qrFor.code)} size={220} label={interpolate(s.qrLabel, { code: qrFor.code })} className="size-56" />
            <p className="text-xl font-extrabold text-ink" dir="ltr">{qrFor.code}</p>
          </div>
        )}
      </Modal>
    </>
  );
}

function VanForm({ unit, onClose }: { unit: MobileUnit | null; onClose: () => void }) {
  const { t } = useI18n();
  const s = t.staff.mobile.units;
  const toast = useToast();
  const save = useSaveUnit();
  const [v, setV] = useState({
    code: unit?.code ?? "BB-MU-",
    plate: unit?.plate ?? "",
    team_leader_en: unit?.team_leader_en ?? "",
    team_leader_ar: unit?.team_leader_ar ?? "",
    registration_valid_until: unit?.registration_valid_until ?? toIsoDay(new Date(Date.now() + 365 * 86_400_000)),
    is_active: unit?.is_active ?? true,
  });
  const [touched, setTouched] = useState(false);
  const missing = (k: keyof typeof v) => touched && typeof v[k] === "string" && !(v[k] as string).trim() ? t.validation.required : undefined;
  const codeInvalid = touched && !/^BB-MU-\d{3}$/.test(v.code) ? t.validation.vanCode : undefined;
  const valid = /^BB-MU-\d{3}$/.test(v.code) && v.plate.trim() && v.team_leader_en.trim() && v.team_leader_ar.trim() && v.registration_valid_until;

  return (
    <Modal
      open
      onClose={onClose}
      title={unit ? interpolate(s.confirmSave, { code: unit.code }) : s.add}
      description={s.deactivateHint}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t.dashboard.confirm.cancel}</Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              setTouched(true);
              if (valid)
                save.mutate(
                  { code: unit?.code ?? null, body: unit ? { ...v, code: undefined } : v },
                  { onSuccess: () => { toast.show({ tone: "success", title: s.saved }); onClose(); } },
                );
            }}
          >
            {t.dashboard.common.save}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label={s.code} dir="ltr" value={v.code} disabled={Boolean(unit)} onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })} error={codeInvalid} required />
        <TextField label={s.plate} dir="rtl" value={v.plate} onChange={(e) => setV({ ...v, plate: e.target.value })} error={missing("plate")} required />
        <TextField label={s.leaderEn} dir="ltr" value={v.team_leader_en} onChange={(e) => setV({ ...v, team_leader_en: e.target.value })} error={missing("team_leader_en")} required />
        <TextField label={s.leaderAr} dir="rtl" value={v.team_leader_ar} onChange={(e) => setV({ ...v, team_leader_ar: e.target.value })} error={missing("team_leader_ar")} required />
        <TextField label={s.validUntil} type="date" value={v.registration_valid_until} onChange={(e) => setV({ ...v, registration_valid_until: e.target.value })} required />
        <Checkbox label={s.active} checked={v.is_active} onChange={(e) => setV({ ...v, is_active: e.target.checked })} className="self-end pb-2" />
      </div>
      {save.error && <p className="text-sm font-semibold text-danger">{apiErrorText(t, save.error)}</p>}
    </Modal>
  );
}

/* ---------- Schedule ---------- */

function ScheduleTab() {
  const { t, lang } = useI18n();
  const s = t.staff.mobile.schedule;
  const state = useUrlState();
  const today = toIsoDay(new Date());
  const visits = useVisits({ from: today, ...(state.get("unit") ? { unit: state.get("unit") } : {}), page: String(state.page) });
  const units = useMobileUnits();
  const remove = useDeleteVisit();
  const toast = useToast();
  const [editing, setEditing] = useState<UnitVisit | "new" | null>(null);
  const [cancelling, setCancelling] = useState<UnitVisit | null>(null);

  const columns: Column<UnitVisit>[] = [
    { key: "date", header: s.date, render: (v) => shortDate(v.date, lang) },
    { key: "van", header: s.van, render: (v) => <Code>{v.unit}</Code> },
    { key: "place", header: s.place, render: (v) => <span>{lang === "ar" ? v.name_ar : v.name_en}<span className="block text-xs text-muted">{lang === "ar" ? v.address_ar : v.address_en}</span></span> },
    { key: "hours", header: s.hours, render: (v) => <span dir="ltr">{v.opens.slice(0, 5)}–{v.closes.slice(0, 5)}</span> },
    { key: "gov", header: s.governorate, render: (v) => governorateById(v.governorate)?.name[lang] ?? v.governorate },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (v) => (
        <span className="inline-flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditing(v)}>{t.dashboard.common.edit}</Button>
          <Button size="sm" variant="ghost" onClick={() => setCancelling(v)}>{s.cancel}</Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <DataTable
        caption={t.staff.mobile.tabs.schedule}
        columns={columns}
        rows={visits.data?.results}
        getRowId={(v) => v.id}
        isLoading={visits.isPending}
        isError={visits.isError}
        onRetry={() => visits.refetch()}
        emptyTitle={s.empty}
        pagination={{ page: state.page, pageSize: 20, total: visits.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <SelectField label={s.van} value={state.get("unit")} onChange={(e) => state.set({ unit: e.target.value })} placeholder={t.dashboard.common.all} options={(units.data ?? []).map((u) => ({ value: u.code, label: u.code }))} />
            <Button leadingIcon="plus" className="ms-auto" onClick={() => setEditing("new")}>{s.add}</Button>
          </>
        }
      />
      {editing && <VisitForm visit={editing === "new" ? null : editing} units={units.data ?? []} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={cancelling !== null}
        onClose={() => { setCancelling(null); remove.reset(); }}
        tone="danger"
        title={interpolate(s.confirmCancel, { code: cancelling?.unit ?? "", date: cancelling ? shortDate(cancelling.date, lang) : "" })}
        description={s.confirmCancelText}
        confirmLabel={s.cancel}
        pending={remove.isPending}
        error={apiErrorText(t, remove.error)}
        onConfirm={() => cancelling && remove.mutate(cancelling.id, { onSuccess: () => { toast.show({ tone: "success", title: s.cancelled }); setCancelling(null); } })}
      />
    </>
  );
}

function VisitForm({ visit, units, onClose }: { visit: UnitVisit | null; units: MobileUnit[]; onClose: () => void }) {
  const { t, lang } = useI18n();
  const s = t.staff.mobile.schedule;
  const toast = useToast();
  const save = useSaveVisit();
  const [v, setV] = useState<Omit<UnitVisit, "id">>({
    unit: visit?.unit ?? units.find((u) => u.is_active)?.code ?? "",
    date: visit?.date ?? toIsoDay(new Date(Date.now() + 86_400_000)),
    opens: visit?.opens.slice(0, 5) ?? "10:00",
    closes: visit?.closes.slice(0, 5) ?? "16:00",
    name_en: visit?.name_en ?? "",
    name_ar: visit?.name_ar ?? "",
    address_en: visit?.address_en ?? "",
    address_ar: visit?.address_ar ?? "",
    governorate: visit?.governorate ?? "cairo",
    latitude: visit?.latitude ?? "30.0444",
    longitude: visit?.longitude ?? "31.2357",
  });
  const [touched, setTouched] = useState(false);
  const textKeys = ["name_en", "name_ar", "address_en", "address_ar"] as const;
  const err = (k: (typeof textKeys)[number]) => (touched && !v[k].trim() ? t.validation.required : undefined);
  const valid = textKeys.every((k) => v[k].trim()) && v.unit && v.date;
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch });

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={visit ? s.edit : s.add}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t.dashboard.confirm.cancel}</Button>
          <Button loading={save.isPending} onClick={() => { setTouched(true); if (valid) save.mutate({ id: visit?.id ?? null, body: v }, { onSuccess: () => { toast.show({ tone: "success", title: s.saved }); onClose(); } }); }}>
            {t.dashboard.common.save}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label={s.van} value={v.unit} onChange={(e) => set({ unit: e.target.value })} options={units.filter((u) => u.is_active).map((u) => ({ value: u.code, label: u.code }))} required />
        <TextField label={s.date} type="date" min={toIsoDay(new Date())} value={v.date} onChange={(e) => set({ date: e.target.value })} required />
        <TextField label={s.opens} type="time" value={v.opens} onChange={(e) => set({ opens: e.target.value })} required />
        <TextField label={s.closes} type="time" value={v.closes} onChange={(e) => set({ closes: e.target.value })} required />
        <TextField label={s.siteEn} dir="ltr" value={v.name_en} onChange={(e) => set({ name_en: e.target.value })} error={err("name_en")} required />
        <TextField label={s.siteAr} dir="rtl" value={v.name_ar} onChange={(e) => set({ name_ar: e.target.value })} error={err("name_ar")} required />
        <TextField label={s.addressEn} dir="ltr" value={v.address_en} onChange={(e) => set({ address_en: e.target.value })} error={err("address_en")} required />
        <TextField label={s.addressAr} dir="rtl" value={v.address_ar} onChange={(e) => set({ address_ar: e.target.value })} error={err("address_ar")} required />
        <SelectField label={s.governorate} value={v.governorate} onChange={(e) => set({ governorate: e.target.value })} options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={s.latitude} dir="ltr" inputMode="decimal" value={v.latitude} onChange={(e) => set({ latitude: e.target.value })} />
          <TextField label={s.longitude} dir="ltr" inputMode="decimal" value={v.longitude} onChange={(e) => set({ longitude: e.target.value })} />
        </div>
      </div>
      {save.error && <p className="text-sm font-semibold text-danger">{apiErrorText(t, save.error)}</p>}
    </Modal>
  );
}

/* ---------- Van reports ---------- */

const REPORT_TONES: Record<VanReportStatus, "danger" | "success" | "neutral"> = { new: "danger", reviewed: "success", dismissed: "neutral" };

function ReportsTab() {
  const { t, lang } = useI18n();
  const s = t.staff.mobile.reports;
  const toast = useToast();
  const state = useUrlState({ status: "new" });
  const reports = useReports(state.query);
  const review = useReviewReport();
  const [pending, setPending] = useState<{ report: VanReport; status: "reviewed" | "dismissed" } | null>(null);

  const columns: Column<VanReport>[] = [
    { key: "ref", header: s.reference, render: (r) => <Code>{r.reference}</Code> },
    { key: "code", header: s.code, render: (r) => <span dir="ltr">{r.reported_code || t.dashboard.common.none}</span> },
    { key: "location", header: s.location, render: (r) => r.location },
    { key: "details", header: s.details, className: "max-w-xs", render: (r) => <span className="line-clamp-2">{r.details}</span> },
    { key: "phone", header: s.phone, render: (r) => (r.phone ? <a href={`tel:${r.phone}`} dir="ltr" className="text-brand">{r.phone}</a> : t.dashboard.common.none) },
    { key: "created", header: t.dashboard.common.created, render: (r) => dateTime(r.created_at, lang) },
    { key: "status", header: t.dashboard.common.status, render: (r) => <Badge tone={REPORT_TONES[r.status]} size="sm" dot>{s.statuses[r.status]}</Badge> },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (r) =>
        r.status === "new" && (
          <span className="inline-flex gap-2">
            <Button size="sm" onClick={() => setPending({ report: r, status: "reviewed" })}>{s.reviewed}</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending({ report: r, status: "dismissed" })}>{s.dismiss}</Button>
          </span>
        ),
    },
  ];

  return (
    <>
      <DataTable
        caption={t.staff.mobile.tabs.reports}
        columns={columns}
        rows={reports.data?.results}
        getRowId={(r) => r.id}
        isLoading={reports.isPending}
        isError={reports.isError}
        onRetry={() => reports.refetch()}
        emptyTitle={s.empty}
        pagination={{ page: state.page, pageSize: 20, total: reports.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={<SegmentedControl label={t.dashboard.common.status} value={state.get("status") === "new" ? "new" : "all"} onChange={(v) => state.set({ status: v === "new" ? undefined : "all", tab: "reports" })} options={[{ value: "new", label: s.newOnly }, { value: "all", label: s.all }]} />}
      />
      <ConfirmDialog
        open={pending !== null}
        onClose={() => { setPending(null); review.reset(); }}
        tone={pending?.status === "dismissed" ? "danger" : "primary"}
        title={interpolate(pending?.status === "dismissed" ? s.confirmDismissTitle : s.confirmReviewTitle, { reference: pending?.report.reference ?? "" })}
        confirmLabel={pending?.status === "dismissed" ? s.dismiss : s.reviewed}
        reasonLabel={s.note}
        pending={review.isPending}
        error={apiErrorText(t, review.error)}
        onConfirm={(note) => pending && review.mutate({ id: pending.report.id, status: pending.status, note }, { onSuccess: () => { toast.show({ tone: "success", title: s.done }); setPending(null); } })}
      />
    </>
  );
}
