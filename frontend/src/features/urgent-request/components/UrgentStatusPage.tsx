/**
 * S-09 live status of an urgent request. Look up by code (or arrive with
 * ?code=), then the page polls every 15 s, shows "updated … ago", a summary,
 * units progress and the stage timeline.
 */
import { useSearchParams } from "react-router-dom";
import { Alert, Badge, BloodGroupTag, Button, Card, Icon, PageHeader, ProgressBar, Reveal, Skeleton, TextField } from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { ApiError } from "@/lib/api";
import { formatRelative } from "@/lib/dates";
import { errorText } from "@/lib/formErrors";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useForm } from "@/lib/useForm";
import { firstError, normalizeCode, requestCode, required } from "@/lib/validation";
import { DEMO_REQUEST_CODE } from "@/mocks/urgentRequests";
import { env } from "@/lib/env";
import { useNow, useUrgentStatus } from "../hooks/useUrgentRequest";
import { StatusTimeline } from "./StatusTimeline";

interface Values {
  code: string;
}

const validate = (v: Values) => {
  const code = firstError(v.code, required, requestCode);
  return code ? { code } : {};
};

export function UrgentStatusPage() {
  const { t, lang } = useI18n();
  const s = t.urgent.status;
  useDocumentTitle(s.title, t.meta.siteName);
  const [params, setParams] = useSearchParams();
  const code = params.get("code") ? normalizeCode(params.get("code") ?? "") : null;
  const form = useForm<Values>({ initial: { code: code ?? "" }, validate });
  const status = useUrgentStatus(code);
  const now = useNow();
  const notFound = status.error instanceof ApiError && status.error.status === 404;
  const data = status.data;

  return (
    <>
      <PageHeader title={s.title} lead={s.lead} />
      <div className="container-site py-10 md:py-14">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          <Reveal>
            <Card padding="md">
              <form
                noValidate
                className="flex flex-col gap-4 sm:flex-row sm:items-start"
                onSubmit={form.handleSubmit((values) => setParams({ code: normalizeCode(values.code) }, { replace: true }))}
              >
                <TextField
                  fieldClassName="flex-1"
                  label={s.label}
                  placeholder={s.placeholder}
                  dir="ltr"
                  autoComplete="off"
                  className="uppercase"
                  required
                  value={form.values.code}
                  onChange={(event) => form.setValue("code", event.target.value)}
                  onBlur={() => form.touch("code")}
                  error={errorText(t, form.errors.code)}
                />
                <Button type="submit" className="sm:mt-7">
                  {s.submit}
                </Button>
              </form>
              {(env.useMocks || import.meta.env.DEV) && !code && (
                <p className="mt-3 text-sm text-muted">
                  {s.demo}{" "}
                  <button
                    type="button"
                    dir="ltr"
                    className="font-bold text-brand underline-offset-2 hover:underline"
                    onClick={() => {
                      form.setValue("code", DEMO_REQUEST_CODE);
                      setParams({ code: DEMO_REQUEST_CODE }, { replace: true });
                    }}
                  >
                    {DEMO_REQUEST_CODE}
                  </button>
                </p>
              )}
            </Card>
          </Reveal>

          {code && status.isPending && <Skeleton className="h-96" />}
          {notFound && <Alert tone="danger">{s.notFound}</Alert>}
          {status.isError && !notFound && <Alert tone="danger">{t.errors.loadFailed}</Alert>}

          {data && (
            <Reveal className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
              <Card padding="md" className="flex flex-col gap-5 self-start">
                <div className="flex items-center justify-between gap-3">
                  <Badge tone="danger" dot>
                    {s.live}
                  </Badge>
                  <div className="flex items-center gap-2 text-sm text-muted">
                    <span aria-live="polite">{interpolate(s.updated, { time: formatRelative(new Date(status.dataUpdatedAt), lang, now) })}</span>
                    <button
                      type="button"
                      onClick={() => status.refetch()}
                      className="rounded-sm p-1 text-brand transition-transform hover:rotate-45"
                      aria-label={t.actions.refresh}
                    >
                      <Icon name="refresh" size={18} />
                    </button>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <dt className="text-sm text-muted">{s.summary.code}</dt>
                    <dd dir="ltr" className="text-start font-extrabold text-brand-deep">
                      {data.code}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-sm text-muted">{s.summary.hospital}</dt>
                    <dd className="font-semibold text-ink">{data.hospital[lang]}</dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">{s.summary.group}</dt>
                    <dd>
                      <BloodGroupTag group={data.blood_group} variant="solid" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-muted">{s.summary.urgency}</dt>
                    <dd>
                      <Badge tone={data.urgency === "critical" ? "danger" : data.urgency === "urgent" ? "warning" : "info"}>
                        {t.urgent.urgencies[data.urgency]}
                      </Badge>
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-sm text-muted">{s.summary.component}</dt>
                    <dd className="font-semibold text-ink">{t.urgent.components[data.component]}</dd>
                  </div>
                </dl>
                <div className="flex flex-col gap-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">{s.summary.units}</span>
                    <span className="font-bold text-ink">
                      {interpolate(s.summary.unitsValue, {
                        ready: formatNumber(data.units_ready, lang),
                        total: formatNumber(data.units_requested, lang),
                      })}
                    </span>
                  </div>
                  <ProgressBar value={data.units_ready / data.units_requested} label={s.summary.units} tone="success" />
                </div>
              </Card>
              <Card padding="md">
                {data.rejected ? (
                  <Alert tone="danger" title={s.rejected.title}>
                    {s.rejected.text}
                  </Alert>
                ) : (
                  <StatusTimeline status={data} />
                )}
              </Card>
            </Reveal>
          )}
        </div>
      </div>
    </>
  );
}
