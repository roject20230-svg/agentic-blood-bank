/**
 * ConfirmDialog: every staff/admin action asks before it happens.
 * Optionally requires a reason (reject, discard...), shows the server error in
 * place, and keeps the dialog open while the action runs.
 */
import { useState, type ReactNode } from "react";
import { useI18n } from "@/i18n";
import { Alert } from "../Alert";
import { Button, type ButtonVariant } from "../Button";
import { TextareaField } from "../Input";
import { Modal } from "../Modal";

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  /** Called with the typed reason ("" when no reason is asked). */
  onConfirm: (reason: string) => void;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  tone?: Extract<ButtonVariant, "primary" | "danger">;
  /** Ask for a reason (required). */
  reasonLabel?: string;
  pending?: boolean;
  /** Error message from the last attempt. */
  error?: string | null;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  tone = "primary",
  reasonLabel,
  pending = false,
  error,
  children,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const missingReason = Boolean(reasonLabel) && !reason.trim();

  const close = () => {
    if (pending) return;
    setReason("");
    setTouched(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={pending}>
            {t.dashboard.confirm.cancel}
          </Button>
          <Button
            variant={tone}
            loading={pending}
            onClick={() => {
              setTouched(true);
              if (!missingReason) onConfirm(reason.trim());
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {reasonLabel && (
        <TextareaField
          label={reasonLabel}
          required
          rows={3}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={touched && missingReason ? t.validation.required : undefined}
        />
      )}
      {error && <Alert tone="danger">{error}</Alert>}
    </Modal>
  );
}
