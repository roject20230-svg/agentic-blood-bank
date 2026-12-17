/**
 * S-04d Request a team account (FR-02b). Nobody gets a team account by signing up: this form
 * only starts a request. An admin then calls the workplace's OFFICIAL number to confirm the
 * person, checks a doctor's licence, and only then approves (S-58). The person chooses their
 * own password from a one-time emailed link.
 */
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Alert, Button, Card, Checkbox, Code, Icon, PageHeader, SelectField, TextField } from "@/design-system";
import { useHospitals } from "@/features/urgent-request/hooks/useUrgentRequest";
import { useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { apiErrorText } from "@/lib/apiErrorText";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { toLatinDigits } from "@/lib/validation";
import { useSubmitAccessRequest } from "../api";
import type { AccessRole, NewAccessRequest } from "../types";

type Values = Omit<NewAccessRequest, "preferred_language" | "website">;
const EMPTY: Values = {
  full_name: "",
  job_title: "",
  role: "requester",
  hospital: "",
  department: "",
  work_email: "",
  work_phone: "",
  licence_number: "",
  accept_rules: false,
};
const ROLES: AccessRole[] = ["requester", "staff", "lab"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ]{8,16}$/;

/** Client-side checks; the API runs the same rules. */
export function validateAccess(v: Values): Partial<Record<keyof Values, "required" | "email" | "phone" | "name">> {
  const e: Partial<Record<keyof Values, "required" | "email" | "phone" | "name">> = {};
  if (v.full_name.trim().length < 5) e.full_name = v.full_name.trim() ? "name" : "required";
  if (!v.job_title.trim()) e.job_title = "required";
  if (v.role === "requester" && !v.hospital) e.hospital = "required";
  if (!EMAIL.test(v.work_email.trim())) e.work_email = v.work_email.trim() ? "email" : "required";
  if (!PHONE.test(toLatinDigits(v.work_phone.trim()))) e.work_phone = v.work_phone.trim() ? "phone" : "required";
  if (!v.accept_rules) e.accept_rules = "required";
  return e;
}

export function RequestAccessPage() {
  const { t, lang } = useI18n();
  const s = t.teamAccess.request;
  const to = useRoutePath();
  const hospitals = useHospitals();
  const submit = useSubmitAccessRequest();
  // "Create account" links here with ?role=staff or ?role=requester (S-04e).
  const [params] = useSearchParams();
  const askedRole = params.get("role");
  const [values, setValues] = useState<Values>(() =>
    ROLES.includes(askedRole as AccessRole) ? { ...EMPTY, role: askedRole as AccessRole } : EMPTY,
  );
  const [website, setWebsite] = useState("");
  const [tried, setTried] = useState(false);
  useDocumentTitle(s.title, t.meta.siteName);

  const errors = tried ? validateAccess(values) : {};
  const message = (key: keyof Values) => {
    const code = errors[key];
    if (!code) return undefined;
    return code === "email" ? s.invalidEmail : code === "phone" ? s.invalidPhone : code === "name" ? s.nameTooShort : t.validation.required;
  };
  const set = <K extends keyof Values>(key: K, value: Values[K]) => setValues((v) => ({ ...v, [key]: value }));

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (Object.keys(validateAccess(values)).length) return;
    submit.mutate({
      ...values,
      hospital: values.role === "requester" ? values.hospital : "",
      work_email: values.work_email.trim(),
      work_phone: toLatinDigits(values.work_phone.trim()),
      licence_number: toLatinDigits(values.licence_number.trim()),
      preferred_language: lang,
      website,
    });
  };

  const serverFields = submit.error instanceof ApiError ? Object.keys((submit.error.details.fields as object) ?? {}) : [];

  return (
    <>
      <PageHeader title={s.title} lead={s.lead} />
      <div className="container-site py-10 md:py-14">
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_20rem]">
          {submit.data ? (
            <Card padding="lg" className="flex flex-col items-center gap-4 text-center" role="status">
              <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-strong">
                <Icon name="check" size={32} />
              </span>
              <h2 className="text-h3 font-semibold text-ink">{s.doneTitle}</h2>
              <p className="max-w-md text-muted">{s.doneText}</p>
              <p className="text-sm text-muted">
                {s.reference}: <Code>{submit.data.code}</Code>
              </p>
              <Link to={to("staffLogin")} className="font-semibold text-brand hover:text-brand-deep">
                {s.backToLogin}
              </Link>
            </Card>
          ) : (
            <Card padding="lg">
              <form onSubmit={send} noValidate className="flex flex-col gap-5">
                {submit.isError && serverFields.length === 0 && <Alert tone="danger">{apiErrorText(t, submit.error)}</Alert>}
                <TextField label={s.fullName} required autoComplete="name" value={values.full_name} onChange={(e) => set("full_name", e.target.value)} error={message("full_name")} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField label={s.jobTitle} required autoComplete="organization-title" value={values.job_title} onChange={(e) => set("job_title", e.target.value)} error={message("job_title")} />
                  <TextField label={t.teamAccess.request.department} value={values.department} onChange={(e) => set("department", e.target.value)} />
                </div>
                <SelectField
                  label={s.role}
                  required
                  value={values.role}
                  onChange={(e) => set("role", e.target.value as AccessRole)}
                  options={ROLES.map((r) => ({ value: r, label: s.roles[r] }))}
                />
                {values.role === "requester" && (
                  <SelectField
                    label={s.hospital}
                    required
                    value={values.hospital}
                    placeholder={s.hospitalPlaceholder}
                    onChange={(e) => set("hospital", e.target.value)}
                    error={message("hospital")}
                    options={(hospitals.data ?? []).map((h) => ({ value: h.id, label: h.name[lang] }))}
                  />
                )}
                <div className="grid gap-5 sm:grid-cols-2">
                  <TextField label={s.workEmail} required type="email" dir="ltr" autoComplete="email" hint={s.workEmailHint} value={values.work_email} onChange={(e) => set("work_email", e.target.value)} error={message("work_email")} />
                  <TextField label={s.workPhone} required type="tel" dir="ltr" autoComplete="tel" value={values.work_phone} onChange={(e) => set("work_phone", e.target.value)} error={message("work_phone")} />
                </div>
                <TextField label={s.licence} dir="ltr" hint={s.licenceHint} value={values.licence_number} onChange={(e) => set("licence_number", e.target.value)} />
                {/* Honeypot: hidden from people and screen readers; bots fill it and are ignored. */}
                <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={website} onChange={(e) => setWebsite(e.target.value)} />
                <Checkbox label={s.accept} checked={values.accept_rules} onChange={(e) => set("accept_rules", e.target.checked)} error={message("accept_rules")} />
                <Button type="submit" size="lg" fullWidth loading={submit.isPending}>
                  {submit.isPending ? s.submitting : s.submit}
                </Button>
              </form>
            </Card>
          )}
          <aside className="flex flex-col gap-3 self-start rounded-lg border border-border bg-surface p-5">
            <h2 className="flex items-center gap-2 font-semibold text-ink">
              <Icon name="shield-check" size={18} className="text-brand" />
              {s.stepsTitle}
            </h2>
            <ol className="flex list-decimal flex-col gap-2 ps-5 text-sm text-muted">
              {s.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    </>
  );
}
