/** S-54 Settings: centre info, contact and alert radius, safe-stock levels per group, official vans. */
import { useEffect, useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Alert,
  Badge,
  BloodGroupTag,
  Button,
  Card,
  CardTitle,
  Checkbox,
  Code,
  DataTable,
  Input,
  SelectField,
  SidePanel,
  Skeleton,
  TextField,
  useToast,
  type Column,
} from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { toIsoDay } from "@/lib/dates";
import { GOVERNORATES } from "@/lib/reference/governorates";
import { DemoBadge } from "@/features/where-to-donate";
import { useTestWhatsApp, useWhatsAppStatus } from "@/features/guide/api";
import { useAdminSettings, useCreateVan, useEmailStatus, useSaveSettings, useTestEmail, useUpdateVan, useVans } from "../api";
import { badThresholds, vanState } from "../logic";
import type { AdminSettings, Centre, Threshold, Van } from "../types";

const hhmm = (v: string) => v.slice(0, 5);

export function SettingsPage() {
  const { t } = useI18n();
  const s = t.admin.settings;
  const settings = useAdminSettings();

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {settings.isError && <Alert tone="danger">{apiErrorText(t, settings.error)}</Alert>}
      {!settings.data ? (
        !settings.isError && <Skeleton className="h-96" />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {settings.data.centre && <CentreCard centre={settings.data.centre} />}
          <ContactCard data={settings.data} />
          <RulesCard data={settings.data} />
          <AutonomyCard data={settings.data} />
          <EmailCard />
          <WhatsAppCard />
          <ThresholdsCard rows={settings.data.thresholds} />
          <div className="xl:col-span-2"><VansCard /></div>
        </div>
      )}
    </>
  );
}

function useSave() {
  const { t } = useI18n();
  const toast = useToast();
  const save = useSaveSettings();
  const run = (body: Partial<AdminSettings>) => save.mutate(body, { onSuccess: () => toast.show({ tone: "success", title: t.admin.settings.saved }) });
  return { save, run };
}

function CentreCard({ centre }: { centre: Centre }) {
  const { t, lang } = useI18n();
  const s = t.admin.settings;
  const { save, run } = useSave();
  const [form, setForm] = useState<Centre>({ ...centre, opens: hhmm(centre.opens), closes: hhmm(centre.closes) });
  const set = (key: keyof Centre, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const invalidHours = form.opens >= form.closes;

  return (
    <Card>
      <CardTitle as="h2">{s.centre}</CardTitle>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!invalidHours) run({ centre: form });
        }}
      >
        <TextField label={s.nameEn} dir="ltr" required value={form.name_en} onChange={(e) => set("name_en", e.target.value)} />
        <TextField label={s.nameAr} dir="rtl" required value={form.name_ar} onChange={(e) => set("name_ar", e.target.value)} />
        <TextField label={s.addressEn} dir="ltr" required value={form.address_en} onChange={(e) => set("address_en", e.target.value)} />
        <TextField label={s.addressAr} dir="rtl" required value={form.address_ar} onChange={(e) => set("address_ar", e.target.value)} />
        <SelectField label={s.governorate} value={form.governorate} onChange={(e) => set("governorate", e.target.value)} options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))} />
        <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:max-w-sm">
          <TextField type="time" dir="ltr" label={s.opens} value={form.opens} onChange={(e) => set("opens", e.target.value)} />
          <TextField type="time" dir="ltr" label={s.closes} value={form.closes} onChange={(e) => set("closes", e.target.value)} error={invalidHours ? t.validation.range : undefined} />
        </div>
        {save.isError && <Alert tone="danger" className="sm:col-span-2">{apiErrorText(t, save.error)}</Alert>}
        <div className="sm:col-span-2"><Button type="submit" loading={save.isPending}>{s.save}</Button></div>
      </form>
    </Card>
  );
}

function ContactCard({ data }: { data: AdminSettings }) {
  const { t } = useI18n();
  const s = t.admin.settings;
  const { save, run } = useSave();
  const [form, setForm] = useState({ phone: data.contact_phone, email: data.contact_email, radius: String(data.alert_radius_km) });
  const radius = Number(form.radius);
  const badRadius = !Number.isInteger(radius) || radius < 1 || radius > 200;

  return (
    <Card>
      <CardTitle as="h2">{s.contact}</CardTitle>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!badRadius) run({ contact_phone: form.phone, contact_email: form.email, alert_radius_km: radius });
        }}
      >
        <TextField label={s.phone} type="tel" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        <TextField label={s.email} type="email" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <TextField
          label={s.radius}
          type="number"
          inputMode="numeric"
          min={1}
          max={200}
          dir="ltr"
          hint={s.radiusHint}
          value={form.radius}
          onChange={(e) => setForm({ ...form, radius: e.target.value })}
          error={badRadius ? t.validation.range : undefined}
          fieldClassName="max-w-48"
        />
        {save.isError && <Alert tone="danger">{apiErrorText(t, save.error)}</Alert>}
        <div><Button type="submit" loading={save.isPending}>{s.save}</Button></div>
      </form>
    </Card>
  );
}

function ThresholdsCard({ rows }: { rows: Threshold[] }) {
  const { t } = useI18n();
  const s = t.admin.settings;
  const { save, run } = useSave();
  const [levels, setLevels] = useState(rows);
  useEffect(() => setLevels(rows), [rows]);
  const bad = badThresholds(levels);
  const set = (group: string, key: "critical_below" | "low_below", value: string) =>
    setLevels((all) => all.map((r) => (r.blood_group === group ? { ...r, [key]: Math.max(0, Number(value) || 0) } : r)));

  return (
    <Card className="xl:col-span-2">
      <CardTitle as="h2">{s.thresholds}</CardTitle>
      <p className="mt-1 text-sm text-muted">{s.thresholdsLead}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (bad.length === 0) run({ thresholds: levels });
        }}
      >
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {levels.map((r) => (
            <fieldset key={r.blood_group} className={bad.includes(r.blood_group) ? "rounded-md border border-danger p-3" : "rounded-md border border-border p-3"}>
              <legend className="px-1"><BloodGroupTag group={r.blood_group} size="sm" /></legend>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1 text-xs font-semibold text-ink">
                  {s.critical}
                  <Input type="number" min={0} dir="ltr" value={r.critical_below} onChange={(e) => set(r.blood_group, "critical_below", e.target.value)} />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold text-ink">
                  {s.low}
                  <Input type="number" min={1} dir="ltr" value={r.low_below} onChange={(e) => set(r.blood_group, "low_below", e.target.value)} />
                </label>
              </div>
            </fieldset>
          ))}
        </div>
        {bad.length > 0 && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{s.thresholdError}</p>}
        {save.isError && <Alert tone="danger" className="mt-3">{apiErrorText(t, save.error)}</Alert>}
        <Button type="submit" className="mt-4" loading={save.isPending} disabled={bad.length > 0}>{s.save}</Button>
      </form>
    </Card>
  );
}

function VansCard() {
  const { t, lang } = useI18n();
  const s = t.admin.settings;
  const vans = useVans();
  const [editing, setEditing] = useState<Van | "new" | null>(null);
  const today = toIsoDay(new Date());
  const TONE = { active: "success", inactive: "neutral", expired: "warning" } as const;
  const LABEL = { active: s.vanActive, inactive: s.vanInactive, expired: s.vanExpired };

  const columns: Column<Van>[] = [
    { key: "code", header: s.vanColumns.code, render: (v) => <Code>{v.code}</Code> },
    { key: "plate", header: s.vanColumns.plate, render: (v) => <span dir="ltr">{v.plate}</span> },
    { key: "leader", header: s.vanColumns.leader, render: (v) => (lang === "ar" ? v.team_leader_ar : v.team_leader_en) },
    { key: "valid", header: s.vanColumns.valid, render: (v) => shortDate(v.registration_valid_until, lang) },
    {
      key: "status",
      header: s.vanColumns.status,
      render: (v) => {
        const st = vanState(v, today);
        return (
          <span className="inline-flex flex-wrap gap-1.5">
            <Badge tone={TONE[st]} dot>{LABEL[st]}</Badge>
            {v.is_demo && <DemoBadge />}
          </span>
        );
      },
    },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (v) => <Button size="sm" variant="ghost" onClick={() => setEditing(v)}>{t.admin.users.edit}</Button>,
    },
  ];

  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink">{s.vans}</h2>
          <p className="text-sm text-muted">{s.vansLead}</p>
        </div>
        <Button leadingIcon="plus" variant="outline" onClick={() => setEditing("new")}>{s.addVan}</Button>
      </div>
      <DataTable
        caption={s.vans}
        columns={columns}
        rows={vans.data?.results}
        getRowId={(v) => v.code}
        isLoading={vans.isPending}
        isError={vans.isError}
        onRetry={() => vans.refetch()}
        emptyTitle={s.vans}
      />
      {editing && <VanPanel van={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function VanPanel({ van, onClose }: { van: Van | null; onClose: () => void }) {
  const { t } = useI18n();
  const s = t.admin.settings;
  const toast = useToast();
  const create = useCreateVan();
  const update = useUpdateVan();
  const mutation = van ? update : create;
  const [form, setForm] = useState<Van>(
    van ?? { code: "BB-MU-", plate: "", team_leader_en: "", team_leader_ar: "", registration_valid_until: toIsoDay(new Date(Date.now() + 365 * 86_400_000)), is_active: true },
  );
  const fields = mutation.error instanceof ApiError ? ((mutation.error.details.fields as Record<string, unknown>) ?? {}) : {};
  const set = <K extends keyof Van>(key: K, value: Van[K]) => setForm((f) => ({ ...f, [key]: value }));
  const badCode = !/^BB-MU-\d{3}$/.test(form.code);
  const [submitted, setSubmitted] = useState(false);

  const save = () => {
    setSubmitted(true);
    if (badCode || !form.plate.trim() || !form.team_leader_en.trim() || !form.team_leader_ar.trim()) return;
    const done = { onSuccess: () => { toast.show({ tone: "success", title: interpolate(s.vanSaved, { code: form.code }) }); onClose(); } };
    if (van) update.mutate(form, done);
    else create.mutate(form, done);
  };
  const req = (value: string) => (submitted && !value.trim() ? t.validation.required : undefined);

  return (
    <SidePanel
      open
      onClose={onClose}
      title={van ? interpolate(s.editVan, { code: van.code }) : s.newVan}
      footer={<Button fullWidth loading={mutation.isPending} onClick={save}>{s.save}</Button>}
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextField
          label={s.code}
          dir="ltr"
          required
          disabled={van !== null}
          hint={s.codeHint}
          value={form.code}
          onChange={(e) => set("code", e.target.value.toUpperCase())}
          error={(submitted && badCode) || "code" in fields ? t.validation.vanCode : undefined}
        />
        <TextField label={s.plate} dir="auto" required value={form.plate} onChange={(e) => set("plate", e.target.value)} error={req(form.plate)} />
        <TextField label={s.leaderEn} dir="ltr" required value={form.team_leader_en} onChange={(e) => set("team_leader_en", e.target.value)} error={req(form.team_leader_en)} />
        <TextField label={s.leaderAr} dir="rtl" required value={form.team_leader_ar} onChange={(e) => set("team_leader_ar", e.target.value)} error={req(form.team_leader_ar)} />
        <TextField label={s.validUntil} type="date" dir="ltr" required value={form.registration_valid_until} onChange={(e) => set("registration_valid_until", e.target.value)} />
        <Checkbox label={s.vanActive} checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
        {mutation.isError && Object.keys(fields).length === 0 && <Alert tone="danger">{apiErrorText(t, mutation.error)}</Alert>}
      </form>
    </SidePanel>
  );
}

/** S-54: is an email provider connected? One click sends a test email to the admin. */
function EmailCard() {
  const { t } = useI18n();
  const e = t.admin.email;
  const status = useEmailStatus();
  const test = useTestEmail();
  const result = test.data;
  const data = status.data;

  return (
    <Card>
      <CardTitle as="h2">{e.title}</CardTitle>
      {!data ? (
        <Skeleton className="mt-4 h-24" />
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <Alert tone={data.configured ? "success" : "warning"}>
            {data.configured ? interpolate(e.configured, { host: data.host, from: data.from_email }) : e.notConfigured}
          </Alert>
          {!data.configured && <p className="text-sm text-muted">{e.howTo}</p>}
          {data.demo_mode && <p className="text-sm text-muted">{e.demo}</p>}
          <div>
            <Button variant="outline" leadingIcon="mail" loading={test.isPending} disabled={!data.configured} onClick={() => test.mutate()}>
              {e.test}
            </Button>
          </div>
          {result?.sent && <Alert tone="success">{interpolate(e.sent, { to: result.to ?? "" })}</Alert>}
          {result && !result.sent && (
            <Alert tone="danger">
              {result.error === "no_admin_email" ? e.noAdminEmail : interpolate(e.failed, { error: result.error ?? "?" })}
            </Alert>
          )}
          {test.isError && <Alert tone="danger">{apiErrorText(t, test.error)}</Alert>}
        </div>
      )}
    </Card>
  );
}

/** FR-59 donation intervals by sex and FR-11 reminders (admin-set eligibility rules). */
function RulesCard({ data }: { data: AdminSettings }) {
  const { t } = useI18n();
  const r = t.admin.rules;
  const { save, run } = useSave();
  const [male, setMale] = useState(String(data.interval_days_male));
  const [female, setFemale] = useState(String(data.interval_days_female));
  const [reminders, setReminders] = useState(data.reminders_enabled);
  const bad = (v: string) => !Number.isInteger(Number(v)) || Number(v) < 56 || Number(v) > 365;

  return (
    <Card>
      <CardTitle as="h2">{r.title}</CardTitle>
      <p className="mt-1 text-sm text-muted">{r.lead}</p>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bad(male) && !bad(female))
            run({ interval_days_male: Number(male), interval_days_female: Number(female), reminders_enabled: reminders });
        }}
      >
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <TextField label={r.male} type="number" min={56} max={365} dir="ltr" value={male} onChange={(e) => setMale(e.target.value)} error={bad(male) ? t.validation.range : undefined} />
          <TextField label={r.female} type="number" min={56} max={365} dir="ltr" value={female} onChange={(e) => setFemale(e.target.value)} error={bad(female) ? t.validation.range : undefined} />
        </div>
        <Checkbox label={r.reminders} checked={reminders} onChange={(e) => setReminders(e.target.checked)} />
        <p className="-mt-2 ms-8 text-sm text-muted">{r.remindersHint}</p>
        {save.isError && <Alert tone="danger">{apiErrorText(t, save.error)}</Alert>}
        <div><Button type="submit" loading={save.isPending}>{t.admin.settings.save}</Button></div>
      </form>
    </Card>
  );
}

/** AI agent autonomy: may the agent alert donors itself on a critical shortage? */
function AutonomyCard({ data }: { data: AdminSettings }) {
  const { t } = useI18n();
  const a = t.admin.autonomy;
  const { save, run } = useSave();
  const [on, setOn] = useState(data.agent_auto_send);
  const [max, setMax] = useState(String(data.agent_auto_max_donors));
  const [level, setLevel] = useState(data.agent_auto_min_level);
  const bad = !Number.isInteger(Number(max)) || Number(max) < 1 || Number(max) > 100;
  return (
    <Card>
      <CardTitle as="h2">{a.title}</CardTitle>
      <p className="mt-1 text-sm text-muted">{a.lead}</p>
      <form
        className="mt-4 flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!bad) run({ agent_auto_send: on, agent_auto_max_donors: Number(max), agent_auto_min_level: level });
        }}
      >
        <Checkbox label={a.toggle} checked={on} onChange={(e) => setOn(e.target.checked)} />
        <ul className="ms-8 -mt-2 list-disc ps-4 text-sm text-muted">
          {a.limits.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <SelectField
          label={a.level}
          value={level}
          onChange={(e) => setLevel(e.target.value as AdminSettings["agent_auto_min_level"])}
          options={(["medium", "high", "critical"] as const).map((v) => ({ value: v, label: a.levels[v] }))}
          fieldClassName="max-w-md"
        />
        <TextField label={a.max} type="number" min={1} max={100} dir="ltr" value={max} onChange={(e) => setMax(e.target.value)} error={bad ? t.validation.range : undefined} fieldClassName="max-w-48" />
        {save.isError && <Alert tone="danger">{apiErrorText(t, save.error)}</Alert>}
        <div><Button type="submit" loading={save.isPending}>{t.admin.settings.save}</Button></div>
      </form>
    </Card>
  );
}

/** The free WhatsApp test number: sends only to the team's own phones (docs/whatsapp.md). */
function WhatsAppCard() {
  const { t, lang } = useI18n();
  const w = t.guide.whatsapp;
  const status = useWhatsAppStatus();
  const test = useTestWhatsApp();
  const data = status.data;
  const result = test.data;

  return (
    <Card>
      <CardTitle as="h2">{w.title}</CardTitle>
      {status.isError ? (
        <Alert tone="danger" className="mt-4">{apiErrorText(t, status.error)}</Alert>
      ) : !data ? (
        <Skeleton className="mt-4 h-24" />
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          <Alert tone={data.configured ? "success" : "warning"}>
            {data.configured ? interpolate(w.ready, { numbers: `\u2066${data.numbers.join(", ")}\u2069` }) : w.notConfigured}
          </Alert>
          <p className="text-sm text-muted">{w.howTo}</p>
          <div>
            <Button variant="outline" leadingIcon="chat" loading={test.isPending} disabled={!data.configured} onClick={() => test.mutate()}>{w.test}</Button>
          </div>
          {test.isError && <Alert tone="danger">{apiErrorText(t, test.error)}</Alert>}
          {result && (
            <Alert tone={result.accepted ? "success" : "danger"}>
              {result.accepted ? interpolate(w.accepted, { count: formatNumber(result.accepted, lang) }) : interpolate(w.failed, { error: result.error ?? "?" })}
            </Alert>
          )}
        </div>
      )}
    </Card>
  );
}
