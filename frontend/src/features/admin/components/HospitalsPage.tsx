/**
 * S-59 Hospitals (admin): official phone (FR-02b, verifies team account requests by phone)
 * and the blood bank's address + map location (FR-47, urgent alerts go to donors nearby
 * and tell them where to go).
 */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  DataTable,
  SelectField,
  SidePanel,
  TextField,
  useToast,
  type Column,
} from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { GOVERNORATES } from "@/lib/reference/governorates";
import { useAdminHospitals, useCreateHospital, useUpdateHospital } from "../api";
import type { AdminHospital } from "../types";

const EMPTY: AdminHospital = {
  slug: "",
  name_en: "",
  name_ar: "",
  phone: "",
  governorate: "",
  address_en: "",
  address_ar: "",
  latitude: null,
  longitude: null,
  is_active: true,
};

export function HospitalsPage() {
  const { t, lang } = useI18n();
  const h = t.admin.hospitals;
  const hospitals = useAdminHospitals();
  const [editing, setEditing] = useState<AdminHospital | "new" | null>(null);

  const columns: Column<AdminHospital>[] = [
    { key: "name", header: h.columns.name, render: (x) => <span className="font-semibold">{lang === "ar" ? x.name_ar : x.name_en}</span> },
    {
      key: "phone",
      header: h.columns.phone,
      render: (x) => (x.phone ? <span dir="ltr">{x.phone}</span> : <Badge tone="warning">{h.noPhone}</Badge>),
    },
    {
      key: "place",
      header: h.columns.place,
      render: (x) =>
        x.latitude ? <Badge tone="success" dot>{h.onMap}</Badge> : <Badge tone="warning">{h.noLocation}</Badge>,
    },
    { key: "staff", header: h.columns.staff, render: (x) => x.staff_count ?? 0 },
    {
      key: "status",
      header: h.columns.status,
      render: (x) => <Badge tone={x.is_active ? "success" : "neutral"} dot>{x.is_active ? h.activeLabel : h.inactiveLabel}</Badge>,
    },
    {
      key: "actions",
      header: <span className="sr-only">{t.dashboard.common.actions}</span>,
      align: "end",
      render: (x) => <Button size="sm" variant="ghost" onClick={() => setEditing(x)}>{h.edit}</Button>,
    },
  ];

  return (
    <>
      <PageHeading
        title={h.title}
        lead={h.lead}
        actions={<Button leadingIcon="plus" onClick={() => setEditing("new")}>{h.add}</Button>}
      />
      <DataTable
        caption={h.title}
        columns={columns}
        rows={hospitals.data}
        getRowId={(x) => x.slug}
        isLoading={hospitals.isPending}
        isError={hospitals.isError}
        onRetry={() => hospitals.refetch()}
        emptyTitle={h.empty}
      />
      {editing && <HospitalPanel hospital={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function HospitalPanel({ hospital, onClose }: { hospital: AdminHospital | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const h = t.admin.hospitals;
  const toast = useToast();
  const create = useCreateHospital();
  const update = useUpdateHospital();
  const mutation = hospital ? update : create;
  const [form, setForm] = useState<AdminHospital>(hospital ?? EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const fields = mutation.error instanceof ApiError ? ((mutation.error.details.fields as Record<string, string[]>) ?? {}) : {};
  const set = <K extends keyof AdminHospital>(key: K, value: AdminHospital[K]) => setForm((f) => ({ ...f, [key]: value }));
  const req = (value: string) => (submitted && !value.trim() ? t.validation.required : undefined);
  const halfLocation = Boolean(form.latitude) !== Boolean(form.longitude);

  const save = () => {
    setSubmitted(true);
    if (!form.name_en.trim() || !form.name_ar.trim() || halfLocation) return;
    const body = { ...form, latitude: form.latitude || null, longitude: form.longitude || null };
    const name = lang === "ar" ? form.name_ar : form.name_en;
    const done = { onSuccess: () => { toast.show({ tone: "success", title: interpolate(h.saved, { name }) }); onClose(); } };
    if (hospital) update.mutate(body, done);
    else create.mutate(body, done);
  };
  const fieldError = (key: string) => fields[key]?.[0];

  return (
    <SidePanel
      open
      onClose={onClose}
      title={hospital ? interpolate(h.editTitle, { name: lang === "ar" ? hospital.name_ar : hospital.name_en }) : h.newTitle}
      footer={<Button fullWidth loading={mutation.isPending} onClick={save}>{h.save}</Button>}
    >
      <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <TextField label={h.nameEn} dir="ltr" required value={form.name_en} onChange={(e) => set("name_en", e.target.value)} error={req(form.name_en)} />
        <TextField label={h.nameAr} dir="rtl" required value={form.name_ar} onChange={(e) => set("name_ar", e.target.value)} error={req(form.name_ar)} />
        <TextField label={h.phone} type="tel" dir="ltr" hint={h.phoneHint} value={form.phone} onChange={(e) => set("phone", e.target.value)} error={fieldError("phone")} />
        <SelectField
          label={h.governorate}
          value={form.governorate}
          onChange={(e) => set("governorate", e.target.value)}
          options={[{ value: "", label: "—" }, ...GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))]}
        />
        <TextField label={h.addressEn} dir="ltr" hint={h.addressHint} value={form.address_en} onChange={(e) => set("address_en", e.target.value)} />
        <TextField label={h.addressAr} dir="rtl" value={form.address_ar} onChange={(e) => set("address_ar", e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <TextField label={h.latitude} dir="ltr" inputMode="decimal" value={form.latitude ?? ""} onChange={(e) => set("latitude", e.target.value)} error={fieldError("latitude") ?? (submitted && halfLocation ? t.validation.required : undefined)} />
          <TextField label={h.longitude} dir="ltr" inputMode="decimal" value={form.longitude ?? ""} onChange={(e) => set("longitude", e.target.value)} error={fieldError("longitude")} />
        </div>
        <p className="-mt-2 text-xs text-muted">{h.locationHint}</p>
        <Checkbox label={h.active} checked={form.is_active} onChange={(e) => set("is_active", e.target.checked)} />
        {mutation.isError && Object.keys(fields).length === 0 && <Alert tone="danger">{apiErrorText(t, mutation.error)}</Alert>}
      </form>
    </SidePanel>
  );
}
