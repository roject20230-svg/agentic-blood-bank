/** S-61 Profile: edit own name, contact and language (role/username are read-only, FR-03). */
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Button, Card, ChoiceGroup, Skeleton, TextField, useToast } from "@/design-system";
import { switchLangPath, useI18n, type Lang } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { errorText } from "@/lib/formErrors";
import { egyptianMobile, email, normalizeEgyptianMobile } from "@/lib/validation";
import { useMe, useUpdateProfile } from "../api";

export function ProfilePage() {
  const { t, lang } = useI18n();
  const s = t.dashboard.profile;
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const me = useMe();
  const update = useUpdateProfile();
  const [v, setV] = useState({ first_name: "", last_name: "", email: "", phone: "", preferred_language: lang as Lang });
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (me.data) {
      const d = me.data;
      setV({ first_name: d.first_name, last_name: d.last_name, email: d.email, phone: d.phone, preferred_language: d.preferred_language });
    }
  }, [me.data]);

  const emailError = touched ? errorText(t, email(v.email)) : undefined;
  const phoneError = touched && v.phone ? errorText(t, egyptianMobile(v.phone)) : undefined;

  const save = () => {
    setTouched(true);
    if (email(v.email) || (v.phone && egyptianMobile(v.phone))) return;
    update.mutate(
      { ...v, phone: v.phone ? normalizeEgyptianMobile(v.phone) : "" },
      {
        onSuccess: (updated) => {
          toast.show({ tone: "success", title: s.saved });
          if (updated.preferred_language !== lang) navigate(switchLangPath(location.pathname, updated.preferred_language), { replace: true });
        },
      },
    );
  };

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      {!me.data ? (
        <Skeleton className="h-96 max-w-3xl" />
      ) : (
        <Card className="max-w-3xl">
          <dl className="mb-6 grid grid-cols-2 gap-4 rounded-md bg-page p-4 text-sm">
            <div><dt className="text-muted">{s.username}</dt><dd className="font-semibold" dir="ltr">{me.data.username}</dd></div>
            <div><dt className="text-muted">{s.role}</dt><dd className="font-semibold">{t.dashboard.roles[me.data.role]}</dd></div>
          </dl>
          <form noValidate className="grid gap-5 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
            <TextField label={s.firstName} value={v.first_name} onChange={(e) => setV({ ...v, first_name: e.target.value })} autoComplete="given-name" />
            <TextField label={s.lastName} value={v.last_name} onChange={(e) => setV({ ...v, last_name: e.target.value })} autoComplete="family-name" />
            <TextField label={s.email} type="email" dir="ltr" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} error={emailError} autoComplete="email" />
            <TextField label={s.phone} type="tel" dir="ltr" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} error={phoneError} autoComplete="tel" />
            <ChoiceGroup className="sm:col-span-2" type="radio" legend={s.language} columns={2} value={v.preferred_language} onChange={(l) => setV({ ...v, preferred_language: l })} options={[{ value: "en", label: <span lang="en">{s.english}</span> }, { value: "ar", label: <span lang="ar">{s.arabic}</span> }]} />
            <p className="text-sm text-muted sm:col-span-2">{s.passwordHint}</p>
            {update.isError && <Alert tone="danger" className="sm:col-span-2">{apiErrorText(t, update.error)}</Alert>}
            <Button type="submit" loading={update.isPending} className="self-start">{s.save}</Button>
          </form>
        </Card>
      )}
    </>
  );
}
