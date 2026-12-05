/** Style guide: cards, alerts, modal, toast, accordion and skeletons. */
import { useState } from "react";
import {
  Accordion,
  Alert,
  BloodGroupTag,
  Button,
  Card,
  CardTitle,
  Icon,
  Modal,
  Skeleton,
  SkeletonText,
  Stagger,
  StaggerItem,
  useToast,
  type AlertTone,
} from "@/design-system";
import { useI18n } from "@/i18n";
import { Caption, StyleSection } from "../StyleSection";

export function CardSection() {
  const { t } = useI18n();
  const c = t.styleGuide.cards;
  return (
    <StyleSection id="cards" title={t.styleGuide.sections.cards}>
      <Stagger className="grid gap-6 md:grid-cols-3">
        <StaggerItem>
          <Card>
            <CardTitle>{c.title}</CardTitle>
            <p className="mt-2 text-muted">{c.text}</p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card interactive tabIndex={0}>
            <CardTitle>{c.interactiveTitle}</CardTitle>
            <p className="mt-2 text-muted">{c.interactiveText}</p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          {/* glass card shown over a blush/artery backdrop, as in the hero */}
          <div className="rounded-lg bg-artery/60 p-4">
            <Card variant="glass">
              <div className="flex items-center gap-2 text-brand">
                <Icon name="drop" size={20} />
                <CardTitle>{c.glassTitle}</CardTitle>
              </div>
              <p className="mt-2 text-ink">{c.glassText}</p>
              <div className="mt-3 flex gap-2">
                <BloodGroupTag group="O-" status="critical" variant="solid" />
                <BloodGroupTag group="B-" status="low" />
              </div>
            </Card>
          </div>
        </StaggerItem>
      </Stagger>
    </StyleSection>
  );
}

const ALERT_TONES: AlertTone[] = ["info", "success", "warning", "danger"];

export function AlertSection() {
  const { t } = useI18n();
  const a = t.styleGuide.alerts;
  const [dismissed, setDismissed] = useState(false);
  const content: Record<AlertTone, { title: string; text: string }> = {
    info: { title: a.infoTitle, text: a.infoText },
    success: { title: a.successTitle, text: a.successText },
    warning: { title: a.warningTitle, text: a.warningText },
    danger: { title: a.dangerTitle, text: a.dangerText },
  };
  return (
    <StyleSection id="alerts" title={t.styleGuide.sections.alerts}>
      <div className="grid max-w-3xl gap-4">
        {ALERT_TONES.map((tone) =>
          tone === "danger" ? (
            !dismissed && (
              <Alert
                key={tone}
                tone={tone}
                title={content[tone].title}
                onDismiss={() => setDismissed(true)}
                action={
                  <Button size="sm" variant="outline">
                    {t.errors.reload}
                  </Button>
                }
              >
                {content[tone].text}
              </Alert>
            )
          ) : (
            <Alert key={tone} tone={tone} title={content[tone].title}>
              {content[tone].text}
            </Alert>
          ),
        )}
      </div>
    </StyleSection>
  );
}

export function OverlaySection() {
  const { t } = useI18n();
  const o = t.styleGuide.overlays;
  const toast = useToast();
  const [open, setOpen] = useState(false);
  return (
    <StyleSection id="overlays" title={t.styleGuide.sections.overlays}>
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => setOpen(true)}>{o.openModal}</Button>
        <Button
          variant="secondary"
          onClick={() => toast.show({ tone: "success", title: o.toastSuccessTitle, description: o.toastSuccessText })}
        >
          {o.toastSuccess}
        </Button>
        <Button
          variant="outline"
          onClick={() => toast.show({ tone: "danger", title: o.toastErrorTitle, description: o.toastErrorText })}
        >
          {o.toastError}
        </Button>
      </div>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={o.modalTitle}
        description={o.modalText}
        media={
          <span className="flex size-16 items-center justify-center rounded-full bg-success-soft text-success-strong">
            <Icon name="check" size={32} />
          </span>
        }
        footer={<Button onClick={() => setOpen(false)}>{o.modalConfirm}</Button>}
      />
    </StyleSection>
  );
}

export function AccordionSection() {
  const { t } = useI18n();
  const q = t.styleGuide.faq;
  const items = [
    { id: "who", title: q.q1, content: q.a1 },
    { id: "time", title: q.q2, content: q.a2 },
    { id: "van", title: q.q3, content: q.a3 },
  ];
  return (
    <StyleSection id="accordion" title={t.styleGuide.sections.accordion}>
      <Accordion items={items} defaultOpen={["who"]} className="max-w-3xl" />
    </StyleSection>
  );
}

export function SkeletonSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="skeleton" title={t.styleGuide.sections.skeleton}>
      <Caption>{t.styleGuide.captions.card}</Caption>
      <div role="status" aria-busy="true" aria-label={t.styleGuide.skeletonLabel} className="grid max-w-3xl gap-6 md:grid-cols-2">
        {[0, 1].map((key) => (
          <Card key={key}>
            <div className="flex items-center gap-3">
              <Skeleton shape="circle" className="size-12" />
              <Skeleton shape="text" className="w-1/2" />
            </div>
            <SkeletonText lines={3} className="mt-4" />
          </Card>
        ))}
      </div>
    </StyleSection>
  );
}
