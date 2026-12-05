/**
 * S-07 Verify a van: type the code (or scan the QR where supported), see a
 * clear verified / not-registered answer, and report unregistered vans.
 */
import { useCallback, useState } from "react";
import { Button, Card, PageHeader, Reveal, TextField } from "@/design-system";
import { useI18n } from "@/i18n";
import { errorText } from "@/lib/formErrors";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { firstError, required, vanCode } from "@/lib/validation";
import { useVanVerification } from "../hooks/useVanVerification";
import { nativeBarcodeDetector } from "../qr";
import { QrScanner } from "./QrScanner";
import { ReportForm } from "./ReportForm";
import { VanResult } from "./VanResult";

interface Values {
  code: string;
}

const validate = (v: Values) => {
  const code = firstError(v.code, required, vanCode);
  return code ? { code } : {};
};

export function VerifyVanPage() {
  const { t } = useI18n();
  useDocumentTitle(t.van.title, t.meta.siteName);
  const form = useForm<Values>({ initial: { code: "" }, validate });
  const { setValue } = form;
  const onCodeFromUrl = useCallback((code: string) => setValue("code", code), [setValue]);
  const { verify, run } = useVanVerification(onCodeFromUrl);
  const [scanning, setScanning] = useState(false);
  const [reporting, setReporting] = useState(false);
  const canScan = nativeBarcodeDetector() !== null;

  const check = (code: string) => {
    setReporting(false);
    run(code);
  };

  const onDetected = useCallback(
    (code: string) => {
      setScanning(false);
      setValue("code", code);
      setReporting(false);
      run(code);
    },
    [setValue, run],
  );

  const result = verify.data;

  return (
    <>
      <PageHeader title={t.van.title} lead={t.van.lead} />
      <div className="container-site py-10 md:py-14">
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <Reveal>
            <Card padding="lg" className="max-sm:p-5">
              <form noValidate onSubmit={form.handleSubmit((values) => check(values.code))} className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <TextField
                  fieldClassName="flex-1"
                  label={t.van.form.label}
                  hint={t.van.form.hint}
                  placeholder={t.van.form.placeholder}
                  dir="ltr"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  leadingIcon="truck"
                  required
                  className="uppercase"
                  value={form.values.code}
                  onChange={(event) => form.setValue("code", event.target.value)}
                  onBlur={() => form.touch("code")}
                  error={errorText(t, form.errors.code)}
                />
                <Button type="submit" size="md" loading={verify.isPending} className="sm:mt-7">
                  {verify.isPending ? t.van.form.checking : t.van.form.submit}
                </Button>
              </form>
              {canScan && (
                <Button variant="ghost" leadingIcon="camera" className="mt-3" onClick={() => setScanning(true)}>
                  {t.van.form.scan}
                </Button>
              )}
            </Card>
          </Reveal>

          <div aria-live="polite" className="flex flex-col gap-6">
            {verify.isError && <p className="font-semibold text-danger">{t.errors.generic}</p>}
            {result && <VanResult key={JSON.stringify(result)} result={result} onReport={() => setReporting(true)} />}
            {result?.status === "not_registered" && reporting && <ReportForm code={result.code} />}
          </div>
        </div>
      </div>
      {canScan && <QrScanner open={scanning} onClose={() => setScanning(false)} onDetected={onDetected} />}
    </>
  );
}
