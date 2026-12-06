/** S-11 certificate: a simple printable certificate for one of the donor's own donations. */
import { Link, useParams } from "react-router-dom";
import { DONOR_PATHS, useDashPath } from "@/app/dashboard/paths";
import { Alert, BloodGroupTag, Button, Card, Icon, Logo, Skeleton } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useCertificate } from "../api";

export function CertificatePage() {
  const { t, lang } = useI18n();
  const s = t.donorPortal.certificate;
  const dash = useDashPath();
  const id = Number(useParams().id);
  const cert = useCertificate(id);
  const c = cert.data;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={dash(DONOR_PATHS.history)} className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-deep">
          <Icon name="arrow-left" size={16} className="rtl:rotate-180" />
          {s.back}
        </Link>
        {c && <Button leadingIcon="external-link" onClick={() => window.print()}>{s.print}</Button>}
      </div>
      <h1 className="sr-only">{s.title}</h1>
      {cert.isError && <Alert tone="danger">{apiErrorText(t, cert.error)}</Alert>}
      {!c ? (
        !cert.isError && <Skeleton className="h-96" />
      ) : (
        <Card className="mx-auto max-w-3xl border-2 border-gold/60 p-8 text-center sm:p-12 print:border-gold print:shadow-none">
          <div className="flex justify-center"><Logo /></div>
          <p className="mt-6 text-sm font-semibold tracking-wide text-gold-strong">{s.issuer}</p>
          <h2 className="mt-2 text-3xl font-bold text-brand">{s.heading}</h2>
          <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-ink">
            {interpolate(s.text, {
              name: c.donor_name,
              code: c.donor_code,
              ml: formatNumber(c.volume_ml, lang),
              date: shortDate(c.donated_on, lang),
              place: c.place[lang],
            })}
          </p>
          <p className="mt-4 font-semibold text-brand">{s.thanks}</p>
          <dl className="mt-8 flex flex-wrap items-center justify-center gap-8 text-sm">
            <div><dt className="text-muted">{s.number}</dt><dd className="font-semibold" dir="ltr">{c.certificate_no}</dd></div>
            {c.blood_group && (
              <div className="flex flex-col items-center gap-1"><dt className="text-muted">{s.group}</dt><dd><BloodGroupTag group={c.blood_group} size="sm" /></dd></div>
            )}
          </dl>
        </Card>
      )}
    </>
  );
}
