/**
 * S-08 Urgent request: notice, the form, then a success panel with the
 * tracking code and a link to the live status page (S-09).
 */
import { m } from "motion/react";
import { useState } from "react";
import { useRoutePath } from "@/app/paths";
import { Alert, ButtonLink, Card, Icon, PageHeader, Reveal, useToast } from "@/design-system";
import { useI18n } from "@/i18n";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { normalizeEgyptianMobile, toLatinDigits } from "@/lib/validation";
import { useCreateUrgentRequest } from "../hooks/useUrgentRequest";
import { RequestCode } from "./RequestCode";
import { initialUrgentValues, validateUrgent, type UrgentValues } from "./urgentForm";
import { UrgentRequestForm } from "./UrgentRequestForm";

export function UrgentRequestPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  const toast = useToast();
  const [initial] = useState(initialUrgentValues);
  const form = useForm({ initial, validate: validateUrgent });
  const create = useCreateUrgentRequest();
  useDocumentTitle(t.urgent.title, t.meta.siteName);

  const onSubmit = (v: UrgentValues) =>
    create.mutate(
      {
        hospital_id: v.hospitalId,
        ward: v.ward.trim(),
        blood_group: v.bloodGroup || "O-",
        component: v.component ?? "whole",
        units: Number(toLatinDigits(v.units)),
        urgency: v.urgency,
        needed_by: new Date(v.neededBy).toISOString(),
        patient_ref: v.patientRef.trim(),
        notes: v.notes.trim(),
        contact_name: v.contactName.trim(),
        contact_phone: normalizeEgyptianMobile(v.contactPhone),
        doctor_confirmed: v.confirmed,
      },
      {
        onSuccess: () => {
          toast.show({ tone: "success", title: t.urgent.success.toast });
          window.scrollTo({ top: 0, behavior: "smooth" });
        },
      },
    );

  return (
    <>
      <PageHeader title={t.urgent.title} lead={t.urgent.lead} />
      <div className="container-site py-10 md:py-14">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          {create.data ? (
            <m.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <Card padding="lg" className="flex flex-col items-center gap-4 text-center" role="status">
                <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-strong">
                  <Icon name="check" size={32} />
                </span>
                <h2 className="text-h3 font-semibold text-ink">{t.urgent.success.title}</h2>
                <p className="text-muted">{t.urgent.success.text}</p>
                <RequestCode code={create.data.code} />
                <ButtonLink to={`${to("urgentStatus")}?code=${create.data.code}`} trailingIcon="arrow-right">
                  {t.urgent.success.track}
                </ButtonLink>
              </Card>
            </m.div>
          ) : (
            <>
              <Alert tone="warning">{t.urgent.notice}</Alert>
              <Reveal>
                <Card padding="lg" className="max-sm:p-5">
                  <UrgentRequestForm form={form} onSubmit={onSubmit} submitting={create.isPending} error={create.error} />
                </Card>
              </Reveal>
            </>
          )}
        </div>
      </div>
    </>
  );
}
