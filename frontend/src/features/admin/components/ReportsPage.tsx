/** S-52 Monthly report: donations, usage, discards, expiry (12 months); CSV export and a printable view. */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Button, Card, Skeleton } from "@/design-system";
import { INTL_LOCALE, formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { formatDate } from "@/lib/dates";
import { adminApi, useMonthlyReport } from "../api";
import { monthLabel, reportTotals, saveFile } from "../logic";

const KEYS = ["donations", "used", "discarded", "expired"] as const;

export function ReportsPage() {
  const { t, lang } = useI18n();
  const s = t.admin.reports;
  const report = useMonthlyReport();
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);
  const rows = report.data;
  const totals = rows ? reportTotals(rows) : null;

  const download = async (format: "csv" | "xlsx" = "csv") => {
    setDownloading(true);
    setFailed(false);
    try {
      const file = format === "xlsx" ? await adminApi.reportXlsx() : await adminApi.reportCsv();
      saveFile(file, `blood-bank-report-${new Date().toISOString().slice(0, 7)}.${format}`);
    } catch {
      setFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <PageHeading
        title={s.title}
        lead={s.lead}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" leadingIcon="arrow-up" className="[&_svg]:rotate-180" loading={downloading} onClick={() => download("csv")}>{s.csv}</Button>
            <Button variant="outline" leadingIcon="arrow-up" className="[&_svg]:rotate-180" loading={downloading} onClick={() => download("xlsx")}>{s.excel}</Button>
            <Button leadingIcon="external-link" onClick={() => window.print()} disabled={!rows}>{s.print}</Button>
          </div>
        }
      />
      <p className="mb-4 hidden text-sm text-muted print:block">{interpolate(s.printedOn, { date: formatDate(new Date(), lang, { weekday: undefined }) })}</p>
      {failed && <Alert tone="danger" className="mb-4 print:hidden">{s.downloadFailed}</Alert>}
      {report.isError && <Alert tone="danger">{apiErrorText(t, report.error)}</Alert>}
      {!rows ? (
        !report.isError && <Skeleton className="h-96" />
      ) : (
        <Card padding="none" className="overflow-x-auto print:shadow-none">
          <table className="w-full text-sm">
            <caption className="sr-only">{s.title}</caption>
            <thead className="bg-page text-start text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 text-start font-semibold">{s.columns.month}</th>
                {KEYS.map((key) => (
                  <th key={key} scope="col" className="px-4 py-3 text-end font-semibold">{s.columns[key]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((r) => (
                <tr key={r.month}>
                  <th scope="row" className="px-4 py-3 text-start font-semibold text-ink">{monthLabel(r.month, INTL_LOCALE[lang])}</th>
                  {KEYS.map((key) => (
                    <td key={key} className="px-4 py-3 text-end tabular-nums">{formatNumber(r[key], lang)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot className="border-t-2 border-border-strong font-bold">
                <tr>
                  <th scope="row" className="px-4 py-3 text-start">{s.total}</th>
                  {KEYS.map((key) => (
                    <td key={key} className="px-4 py-3 text-end tabular-nums">{formatNumber(totals[key], lang)}</td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </Card>
      )}
    </>
  );
}
