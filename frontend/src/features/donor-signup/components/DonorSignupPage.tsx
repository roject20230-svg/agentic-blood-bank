/**
 * S-03 Become a donor: the form card, a "why register" panel, and a success
 * modal + toast with the new donor code.
 */
import { useState } from "react";
import { useRoutePath } from "@/app/paths";
import { ButtonLink, Card, Icon, Modal, PageHeader, Reveal, useToast } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { toRegistration, useDonorSignupForm, type SignupValues } from "../hooks/useDonorSignupForm";
import { SignupForm } from "./SignupForm";

export function DonorSignupPage() {
  const { t } = useI18n();
  const to = useRoutePath();
  const toast = useToast();
  const { form, register } = useDonorSignupForm();
  const [donorCode, setDonorCode] = useState<string | null>(null);
  useDocumentTitle(t.donor.title, t.meta.siteName);

  const onSubmit = (values: SignupValues) =>
    register.mutate(toRegistration(values), {
      onSuccess: ({ donor_code }) => {
        setDonorCode(donor_code);
        toast.show({ tone: "success", title: t.donor.success.toast });
      },
      onError: (error) => {
        if (!(error instanceof ApiError)) return;
        if (error.code === "national_id_taken") form.setServerErrors({ nationalId: t.donor.errors.nationalIdTaken });
        if (error.code === "username_taken") form.setServerErrors({ username: t.donor.errors.usernameTaken });
      },
    });

  return (
    <>
      <PageHeader title={t.donor.title} lead={t.donor.lead} />
      <div className="container-site grid gap-8 py-10 md:py-14 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Reveal>
          <Card padding="lg" className="max-sm:p-5">
            <SignupForm form={form} onSubmit={onSubmit} submitting={register.isPending} error={register.error} />
          </Card>
        </Reveal>
        <Reveal delay={0.1} className="lg:sticky lg:top-28 lg:self-start">
          <Card variant="blush" padding="md">
            <h2 className="mb-4 text-h4 font-semibold text-brand-deep">{t.donor.benefits.title}</h2>
            <ul className="flex flex-col gap-3">
              {t.donor.benefits.items.map((item) => (
                <li key={item} className="flex items-start gap-3 text-ink">
                  <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-surface">
                    <Icon name="check" size={14} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </Card>
        </Reveal>
      </div>

      <Modal
        open={donorCode !== null}
        onClose={() => setDonorCode(null)}
        title={t.donor.success.title}
        description={donorCode ? interpolate(t.donor.success.text, { code: donorCode }) : undefined}
        media={
          <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-strong">
            <Icon name="check" size={32} />
          </span>
        }
        footer={
          <>
            <ButtonLink to={to("eligibility")} variant="outline">
              {t.donor.success.eligibility}
            </ButtonLink>
            <ButtonLink to={to("login")}>{t.donor.success.login}</ButtonLink>
          </>
        }
      />
    </>
  );
}
