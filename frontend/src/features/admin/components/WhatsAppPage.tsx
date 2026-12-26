/** S-63 WhatsApp: link a number by QR code (whatsapp-bridge/, Baileys), test it, unlink it. */
import { useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { Alert, Button, Card, ConfirmDialog, Skeleton } from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { apiErrorText } from "@/lib/apiErrorText";
import { useWhatsAppAction, useWhatsAppLink } from "../api";

const TONES = { not_configured: "warning", offline: "warning", ready: "info", connecting: "info", qr: "info", connected: "success" } as const;

export function WhatsAppPage() {
  const { t, lang } = useI18n();
  const s = t.admin.whatsapp;
  const link = useWhatsAppLink();
  const action = useWhatsAppAction();
  const [unlinking, setUnlinking] = useState(false);
  const [tested, setTested] = useState(false);
  const d = link.data;
  const steps = d?.state === "not_configured" ? s.setup : d?.state === "offline" ? s.start : d?.state === "qr" ? s.scan : null;
  const last = tested ? d?.last_test : null;

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <Card className="max-w-3xl">
        {link.isError && !d ? (
          <Alert tone="danger">{apiErrorText(t, link.error)}</Alert>
        ) : !d ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="flex flex-col gap-5">
            <div role="status">
              <Alert tone={TONES[d.state]}>{interpolate(s.states[d.state], { phone: `\u2066${d.phone}\u2069` })}</Alert>
            </div>
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              {d.state === "qr" && d.qr && (
                <img src={d.qr} alt={s.qrAlt} width={280} height={280} className="shrink-0 rounded-md border border-border bg-surface p-2" />
              )}
              {steps && (
                <ol className="flex list-inside list-decimal flex-col gap-3 text-ink">
                  {steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              )}
            </div>
            {d.state === "connecting" && <Skeleton className="size-72 max-w-full self-center sm:self-start" />}
            <div className="flex flex-wrap gap-3">
              {d.state === "ready" && <Button leadingIcon="qr-code" loading={action.isPending} onClick={() => action.mutate("link")}>{s.link}</Button>}
              {d.state === "connected" && (
                <>
                  <Button variant="outline" leadingIcon="chat" loading={action.isPending} onClick={() => { setTested(true); action.mutate("test"); }}>{s.test}</Button>
                  <Button variant="ghost" onClick={() => setUnlinking(true)}>{s.unlink}</Button>
                </>
              )}
            </div>
            {last && (
              <Alert tone={last.status === "sent" ? "success" : last.status === "failed" ? "danger" : "info"}>
                {last.status === "sent" ? s.testSent : last.status === "failed" ? interpolate(s.testFailed, { error: last.error }) : s.testing}
              </Alert>
            )}
            {d.waiting > 0 && !last && <p className="text-sm text-muted">{interpolate(s.waiting, { count: formatNumber(d.waiting, lang) })}</p>}
            {action.error && !unlinking && <Alert tone="danger">{apiErrorText(t, action.error)}</Alert>}
            <div className="flex flex-col gap-2 border-t border-border pt-4 text-sm text-muted">
              <p>{s.risk}</p>
              {d.demo_mode && <p>{s.demo}</p>}
            </div>
          </div>
        )}
      </Card>
      <ConfirmDialog
        open={unlinking}
        onClose={() => { setUnlinking(false); action.reset(); }}
        tone="danger"
        title={s.unlinkTitle}
        description={s.unlinkText}
        confirmLabel={s.unlink}
        pending={action.isPending}
        error={apiErrorText(t, action.error)}
        onConfirm={() => action.mutate("logout", { onSuccess: () => setUnlinking(false) })}
      />
    </>
  );
}
