/**
 * S-53 Users & roles: invite users, change roles, (de)activate, verify pending donors.
 * The API refuses an admin removing their own admin role; the form explains it up front.
 */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Alert,
  Badge,
  BloodGroupTag,
  Button,
  Checkbox,
  Code,
  ConfirmDialog,
  DataTable,
  Input,
  SelectField,
  SidePanel,
  Tabs,
  TextField,
  useToast,
  type Column,
} from "@/design-system";
import { useSessionUser } from "@/features/auth";
import type { Role } from "@/features/auth/types";
import { dateTime, shortDate } from "@/features/staff/components/shared";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { governorateById } from "@/lib/reference/governorates";
import { useUrlState } from "@/lib/useUrlState";
import { useCreateUser, useHospitalOptions, usePendingDonors, useUpdateUser, useUsers, useVerifyDonor } from "../api";
import type { AdminUser, AssignableRole, NewUser, PendingDonor } from "../types";

const ROLES: Role[] = ["admin", "staff", "lab", "requester", "donor"];
const ASSIGNABLE: AssignableRole[] = ["admin", "staff", "lab", "requester"];
type Tab = "users" | "pending";

/** Field errors from the API, mapped to our own (translated) words by the caller. */
function fieldsOf(error: unknown): Record<string, unknown> {
  return error instanceof ApiError ? ((error.details.fields as Record<string, unknown>) ?? {}) : {};
}

export function UsersPage() {
  const { t } = useI18n();
  const s = t.admin.users;
  const state = useUrlState({ tab: "users" });
  const tab = (state.get("tab") || "users") as Tab;

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Tabs
        label={s.title}
        value={tab}
        onChange={(v) => state.set({ tab: v === "users" ? undefined : v, page: undefined })}
        tabs={[
          { value: "users", label: s.tabs.users },
          { value: "pending", label: s.tabs.pending },
        ]}
      >
        {tab === "users" ? <UsersTab /> : <PendingTab />}
      </Tabs>
    </>
  );
}

function UsersTab() {
  const { t, lang } = useI18n();
  const s = t.admin.users;
  const me = useSessionUser();
  const state = useUrlState({ tab: "users" });
  const users = useUsers({ ...state.query, tab: undefined });
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [inviting, setInviting] = useState(false);

  const columns: Column<AdminUser>[] = [
    {
      key: "name",
      header: s.columns.name,
      render: (u) => (
        <span>
          <span className="block font-semibold text-ink">
            {[u.first_name, u.last_name].filter(Boolean).join(" ") || u.username} {u.id === me?.id && <span className="text-xs text-muted">{s.you}</span>}
          </span>
          <span className="block text-xs text-muted" dir="ltr">{u.email}</span>
        </span>
      ),
    },
    { key: "username", header: s.columns.username, sortKey: "username", render: (u) => <Code>{u.username}</Code> },
    { key: "role", header: s.columns.role, sortKey: "role", render: (u) => <Badge tone={u.role === "admin" ? "brand" : "neutral"}>{t.dashboard.roles[u.role]}</Badge> },
    { key: "hospital", header: s.columns.hospital, render: (u) => (u.hospital ? u.hospital[lang] : t.dashboard.common.none) },
    { key: "status", header: s.columns.status, render: (u) => <Badge tone={u.is_active ? "success" : "neutral"} dot>{u.is_active ? s.active : s.inactive}</Badge> },
    { key: "login", header: s.columns.lastLogin, sortKey: "last_login", render: (u) => (u.last_login ? dateTime(u.last_login, lang) : s.never) },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (u) => (
        <Button size="sm" variant="ghost" onClick={() => setEditing(u)}>
          {s.edit}
        </Button>
      ),
    },
  ];

  return (
    <>
      <DataTable
        caption={s.tabs.users}
        columns={columns}
        rows={users.data?.results}
        getRowId={(u) => String(u.id)}
        isLoading={users.isPending}
        isError={users.isError}
        onRetry={() => users.refetch()}
        emptyTitle={s.title}
        sort={state.sort}
        onSortChange={state.setSort}
        pagination={{ page: state.page, pageSize: 20, total: users.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {t.dashboard.common.search}
              <Input type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={state.get("search")} onChange={(e) => state.set({ search: e.target.value })} />
            </label>
            <SelectField label={s.roleFilter} value={state.get("role")} onChange={(e) => state.set({ role: e.target.value })} placeholder={s.allRoles} options={ROLES.map((r) => ({ value: r, label: t.dashboard.roles[r] }))} />
            <SelectField
              label={s.statusFilter}
              value={state.get("active")}
              onChange={(e) => state.set({ active: e.target.value })}
              placeholder={s.any}
              options={[
                { value: "1", label: s.active },
                { value: "0", label: s.inactive },
              ]}
            />
            <Button leadingIcon="plus" className="self-end" onClick={() => setInviting(true)}>
              {s.invite}
            </Button>
          </>
        }
      />
      {editing && <EditUserPanel user={editing} isMe={editing.id === me?.id} onClose={() => setEditing(null)} />}
      <InvitePanel open={inviting} onClose={() => setInviting(false)} />
    </>
  );
}

function HospitalSelect({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const { t, lang } = useI18n();
  const hospitals = useHospitalOptions();
  return (
    <SelectField
      label={t.admin.users.hospital}
      required
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={t.admin.users.hospitalPlaceholder}
      error={error}
      options={(hospitals.data ?? []).map((h) => ({ value: h.id, label: h.name[lang] }))}
    />
  );
}

function EditUserPanel({ user, isMe, onClose }: { user: AdminUser; isMe: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const s = t.admin.users;
  const toast = useToast();
  const update = useUpdateUser();
  const isDonor = user.role === "donor";
  const [role, setRole] = useState<Role>(user.role);
  const [active, setActive] = useState(user.is_active);
  const [hospital, setHospital] = useState(user.hospital?.slug ?? "");
  const [resetMfa, setResetMfa] = useState(false);
  const locked = Boolean(user.locked_until && new Date(user.locked_until) > new Date());
  const [unlock, setUnlock] = useState(false);
  const fields = fieldsOf(update.error);
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ") || user.username;

  const save = () =>
    update.mutate(
      {
        id: user.id,
        ...(role !== user.role && !isDonor ? { role: role as AssignableRole } : {}),
        ...(active !== user.is_active ? { is_active: active } : {}),
        ...(role === "requester" ? { hospital } : {}),
        ...(resetMfa ? { reset_mfa: true } : {}),
        ...(unlock ? { unlock: true } : {}),
      },
      {
        onSuccess: () => {
          toast.show({ tone: "success", title: s.saved });
          onClose();
        },
      },
    );

  return (
    <SidePanel
      open
      onClose={onClose}
      title={interpolate(s.editTitle, { name })}
      subtitle={<span dir="ltr">{user.username}</span>}
      footer={
        <Button fullWidth loading={update.isPending} onClick={save}>
          {s.save}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        {isMe && <Alert tone="info">{s.ownRoleNote}</Alert>}
        {locked && (
          <Alert tone="warning" title={s.locked}>
            <Checkbox label={s.unlock} checked={unlock} onChange={(e) => setUnlock(e.target.checked)} />
          </Alert>
        )}
        {isDonor && <Alert tone="info">{s.donorNote}</Alert>}
        <SelectField
          label={s.role}
          value={role}
          disabled={isMe || isDonor}
          onChange={(e) => setRole(e.target.value as Role)}
          options={(isDonor ? ROLES : ASSIGNABLE).map((r) => ({ value: r, label: t.dashboard.roles[r] }))}
        />
        {role === "requester" && <HospitalSelect value={hospital} onChange={setHospital} error={"hospital" in fields ? s.hospitalPlaceholder : undefined} />}
        <div>
          <Checkbox label={s.accountActive} checked={active} disabled={isMe} onChange={(e) => setActive(e.target.checked)} />
          <p className="ms-8 text-sm text-muted">{s.accountActiveHint}</p>
        </div>
        {!isDonor &&
          (user.is_demo_account ? (
            <Alert tone="info">{s.demoAccount}</Alert>
          ) : (
            <div>
              <p className="mb-2 text-sm text-muted">{user.mfa_enabled ? s.mfaOn : s.mfaOff}</p>
              {user.mfa_enabled && <Checkbox label={s.resetMfa} checked={resetMfa} onChange={(e) => setResetMfa(e.target.checked)} />}
              {user.mfa_enabled && <p className="ms-8 text-sm text-muted">{s.resetMfaHint}</p>}
            </div>
          ))}
        {update.isError && Object.keys(fields).length === 0 && <Alert tone="danger">{apiErrorText(t, update.error)}</Alert>}
      </div>
    </SidePanel>
  );
}

const EMPTY: NewUser = { username: "", first_name: "", last_name: "", email: "", role: "staff", preferred_language: "ar", hospital: "" };

function InvitePanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useI18n();
  const s = t.admin.users;
  const v = t.validation;
  const toast = useToast();
  const create = useCreateUser();
  const [form, setForm] = useState<NewUser>(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const fields = fieldsOf(create.error);
  const set = <K extends keyof NewUser>(key: K, value: NewUser[K]) => setForm((f) => ({ ...f, [key]: value }));
  const missing = (key: keyof NewUser) => submitted && !String(form[key]).trim();
  const errorFor = (key: keyof NewUser, message: string = v.required) =>
    missing(key) ? v.required : key in fields ? message : undefined;

  const close = () => {
    setForm(EMPTY);
    setSubmitted(false);
    create.reset();
    onClose();
  };
  const send = () => {
    setSubmitted(true);
    const required: (keyof NewUser)[] = ["username", "first_name", "email", ...(form.role === "requester" ? (["hospital"] as const) : [])];
    if (required.some((k) => !String(form[k]).trim())) return;
    create.mutate(form, {
      onSuccess: () => {
        toast.show({ tone: "success", title: interpolate(s.invited, { email: form.email }) });
        close();
      },
    });
  };

  return (
    <SidePanel
      open={open}
      onClose={close}
      title={s.inviteTitle}
      subtitle={s.inviteText}
      footer={
        <Button fullWidth loading={create.isPending} onClick={send}>
          {s.send}
        </Button>
      }
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
        <TextField label={s.username} required dir="ltr" autoComplete="off" value={form.username} onChange={(e) => set("username", e.target.value)} error={errorFor("username", s.usernameError)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={s.firstName} required value={form.first_name} onChange={(e) => set("first_name", e.target.value)} error={errorFor("first_name")} />
          <TextField label={s.lastName} value={form.last_name} onChange={(e) => set("last_name", e.target.value)} />
        </div>
        <TextField label={s.email} type="email" required dir="ltr" value={form.email} onChange={(e) => set("email", e.target.value)} error={errorFor("email", s.emailError)} />
        <SelectField label={s.role} value={form.role} onChange={(e) => set("role", e.target.value as AssignableRole)} options={ASSIGNABLE.map((r) => ({ value: r, label: t.dashboard.roles[r] }))} />
        {form.role === "requester" && <HospitalSelect value={form.hospital} onChange={(h) => set("hospital", h)} error={errorFor("hospital", s.hospitalPlaceholder)} />}
        <SelectField
          label={s.language}
          value={form.preferred_language}
          onChange={(e) => set("preferred_language", e.target.value as "ar" | "en")}
          options={(["ar", "en"] as const).map((l) => ({ value: l, label: s.languages[l] }))}
        />
        {create.isError && Object.keys(fields).length === 0 && <Alert tone="danger">{apiErrorText(t, create.error)}</Alert>}
      </form>
    </SidePanel>
  );
}

function PendingTab() {
  const { t, lang } = useI18n();
  const s = t.admin.users;
  const toast = useToast();
  const state = useUrlState({ tab: "users" });
  const pending = usePendingDonors({ page: state.page });
  const verify = useVerifyDonor();
  const [target, setTarget] = useState<PendingDonor | null>(null);

  const columns: Column<PendingDonor>[] = [
    { key: "code", header: s.pendingColumns.code, render: (d) => <Code>{d.donor_code}</Code> },
    { key: "name", header: s.pendingColumns.name, render: (d) => d.full_name },
    { key: "id", header: s.pendingColumns.id, render: (d) => <span dir="ltr">{d.masked_national_id}</span> },
    { key: "gov", header: s.pendingColumns.governorate, render: (d) => governorateById(d.governorate)?.name[lang] ?? d.governorate },
    { key: "group", header: s.pendingColumns.group, render: (d) => (d.blood_group ? <BloodGroupTag group={d.blood_group} size="sm" /> : s.unknownGroup) },
    { key: "since", header: s.pendingColumns.since, render: (d) => shortDate(d.created_at.slice(0, 10), lang) },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (d) => (
        <Button size="sm" variant="outline" leadingIcon="shield-check" onClick={() => setTarget(d)}>
          {s.verify}
        </Button>
      ),
    },
  ];

  return (
    <>
      <p className="mb-4 text-sm text-muted">{s.pendingLead}</p>
      <DataTable
        caption={s.tabs.pending}
        columns={columns}
        rows={pending.data?.results}
        getRowId={(d) => d.donor_code}
        isLoading={pending.isPending}
        isError={pending.isError}
        onRetry={() => pending.refetch()}
        emptyTitle={s.pendingEmpty}
        pagination={{ page: state.page, pageSize: 20, total: pending.data?.count ?? 0, onPageChange: state.setPage }}
      />
      <ConfirmDialog
        open={target !== null}
        onClose={() => { setTarget(null); verify.reset(); }}
        title={interpolate(s.verifyTitle, { name: target?.full_name ?? "" })}
        description={interpolate(s.verifyText, { last4: target?.masked_national_id.slice(-4) ?? "" })}
        confirmLabel={s.verify}
        pending={verify.isPending}
        error={verify.isError ? apiErrorText(t, verify.error) : undefined}
        onConfirm={() =>
          target &&
          verify.mutate(target.donor_code, {
            onSuccess: () => {
              toast.show({ tone: "success", title: interpolate(s.verified, { name: target.full_name }) });
              setTarget(null);
            },
          })
        }
      />
    </>
  );
}
