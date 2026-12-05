/** S-33 Unit label: printable label with QR (unit number), group, component and dates. */
import { useNavigate, useParams } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, BloodGroupTag, Button, QrCode, Skeleton } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { useUnits } from "../api";
import { UnitStatusBadge, shortDate } from "./shared";

export function UnitLabelPage() {
  const { t, lang } = useI18n();
  const s = t.staff.label;
  const navigate = useNavigate();
  const { unitNumber = "" } = useParams();
  const units = useUnits({ search: unitNumber });
  const unit = units.data?.results.find((u) => u.unit_number === unitNumber);

  return (
    <>
      <div className="print:hidden">
        <PageHeading
          title={s.title}
          actions={
            <>
              <Button variant="ghost" leadingIcon="arrow-left" onClick={() => navigate(-1)}>
                {s.back}
              </Button>
              <Button leadingIcon="external-link" onClick={() => window.print()} disabled={!unit}>
                {s.print}
              </Button>
            </>
          }
        />
      </div>
      {units.isPending && <Skeleton className="h-64 max-w-md" />}
      {units.isSuccess && !unit && <Alert tone="danger">{s.notFound}</Alert>}
      {unit && (
        <article className="print-area flex max-w-md gap-6 rounded-md border-2 border-ink bg-surface p-6 text-ink" dir="ltr">
          <QrCode value={unit.unit_number} size={128} label={interpolate(s.qr, { unit: unit.unit_number })} className="size-32 shrink-0" />
          <dl className="grid flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm" dir={lang === "ar" ? "rtl" : "ltr"}>
            <dt className="text-muted">{s.unit}</dt>
            <dd className="font-extrabold" dir="ltr">{unit.unit_number}</dd>
            <dt className="text-muted">{s.group}</dt>
            <dd><BloodGroupTag group={unit.blood_group} variant="solid" size="lg" /></dd>
            <dt className="text-muted">{s.component}</dt>
            <dd className="font-semibold">{t.dashboard.common.components[unit.component]}</dd>
            <dt className="text-muted">{s.collected}</dt>
            <dd>{shortDate(unit.collected_on, lang)}</dd>
            <dt className="text-muted">{s.expires}</dt>
            <dd className="font-bold">{shortDate(unit.expires_on, lang)}</dd>
            {unit.donor_code && (
              <>
                <dt className="text-muted">{s.donor}</dt>
                <dd dir="ltr">{unit.donor_code}</dd>
              </>
            )}
            <dt className="text-muted print:hidden">{s.status}</dt>
            <dd className="print:hidden"><UnitStatusBadge status={unit.status} /></dd>
          </dl>
        </article>
      )}
    </>
  );
}
