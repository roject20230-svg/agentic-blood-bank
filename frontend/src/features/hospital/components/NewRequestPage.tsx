/** S-21 New request: blood group, component, units, urgency and the patient FILE number (never a phone). FR-26. */
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { hospitalRequestPath, useDashPath } from "@/app/dashboard/paths";
import { Card, useToast } from "@/design-system";
import { interpolate, useI18n } from "@/i18n";
import { useCreateRequest } from "../api";
import { RequestForm } from "./RequestForm";

export function NewRequestPage() {
  const { t } = useI18n();
  const s = t.hospital.form;
  const dash = useDashPath();
  const navigate = useNavigate();
  const toast = useToast();
  const create = useCreateRequest();

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Card className="max-w-3xl">
        <RequestForm
          submitLabel={s.submit}
          pending={create.isPending}
          error={create.error}
          onSubmit={(values) =>
            create.mutate(values, {
              onSuccess: (created) => {
                toast.show({ tone: "success", title: interpolate(s.sent, { code: created.code }) });
                navigate(dash(hospitalRequestPath(created.code)));
              },
            })
          }
        />
      </Card>
    </>
  );
}
