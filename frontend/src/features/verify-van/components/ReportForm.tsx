/** FR-43: report an unregistered van. Goes to staff for review (FR-44); phone is optional. */
import { m } from "motion/react";
import { useEffect, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { Alert, Button, Card, Icon, TextField, TextareaField, useToast } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { errorText } from "@/lib/formErrors";
import { useForm } from "@/lib/useForm";
import { egyptianMobile, firstError, minLength, normalizeEgyptianMobile, required } from "@/lib/validation";
import { vanApi } from "../api";

interface ReportValues {
  location: string;
  details: string;
  phone: string;
}

const INITIAL: ReportValues = { location: "", details: "", phone: "" };
const validate = (v: ReportValues) => {
  const errors: Partial<Record<keyof ReportValues, string>> = {};
  const location = firstError(v.location, required, minLength(3));
  const details = firstError(v.details, required, minLength(10));
  if (location) errors.location = location;
  if (details) errors.details = details;
  if (v.phone.trim() && egyptianMobile(v.phone)) errors.phone = "phone";
  return errors;
};

export function ReportForm({ code }: { code: string }) {
  const { t } = useI18n();
  const r = t.van.report;
  const toast = useToast();
  const form = useForm({ initial: INITIAL, validate });
  const report = useMutation({ mutationFn: vanApi.report });
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  if (report.data) {
    return (
      <Card variant="blush" padding="md" className="flex items-start gap-3" role="status">
        <Icon name="check-circle" size={24} className="text-success-strong" />
        <div>
          <p className="font-bold text-ink">{r.sentTitle}</p>
          <p className="text-muted">{interpolate(r.sentText, { reference: report.data.reference })}</p>
        </div>
      </Card>
    );
  }

  return (
    <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card padding="lg" className="max-sm:p-5">
        <h2 ref={headingRef} tabIndex={-1} className="text-h4 font-semibold text-ink outline-none">
          {r.title}
        </h2>
        <p className="mt-1 mb-5 text-muted">{r.lead}</p>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={form.handleSubmit((values) =>
            report.mutate(
              { code, location: values.location.trim(), details: values.details.trim(), phone: values.phone ? normalizeEgyptianMobile(values.phone) : "" },
              { onSuccess: () => toast.show({ tone: "success", title: r.toast }) },
            ),
          )}
        >
          {report.isError && <Alert tone="danger">{t.errors.generic}</Alert>}
          <TextField
            label={r.location}
            hint={r.locationHint}
            required
            value={form.values.location}
            onChange={(event) => form.setValue("location", event.target.value)}
            onBlur={() => form.touch("location")}
            error={errorText(t, form.errors.location)}
          />
          <TextareaField
            label={r.details}
            placeholder={r.detailsPlaceholder}
            required
            value={form.values.details}
            onChange={(event) => form.setValue("details", event.target.value)}
            onBlur={() => form.touch("details")}
            error={errorText(t, form.errors.details)}
          />
          <TextField
            label={r.phone}
            hint={r.phoneHint}
            type="tel"
            dir="ltr"
            autoComplete="tel-national"
            value={form.values.phone}
            onChange={(event) => form.setValue("phone", event.target.value)}
            onBlur={() => form.touch("phone")}
            error={errorText(t, form.errors.phone)}
          />
          <Button type="submit" variant="danger" loading={report.isPending} className="self-start">
            {report.isPending ? r.submitting : r.submit}
          </Button>
        </form>
      </Card>
    </m.div>
  );
}
