/**
 * QR scanner dialog: opens the back camera, looks for a QR code a few times a
 * second, and returns the van code. Stops the camera as soon as it closes.
 */
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Modal } from "@/design-system";
import { useI18n } from "@/i18n";
import { extractVanCode, nativeBarcodeDetector } from "../qr";

interface QrScannerProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

const SCAN_INTERVAL_MS = 300;

export function QrScanner({ open, onClose, onDetected }: QrScannerProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const Detector = nativeBarcodeDetector();
    if (!Detector) return undefined;
    const detector = new Detector({ formats: ["qr_code"] });
    let stream: MediaStream | null = null;
    let timer: number | undefined;
    let stopped = false;

    const scan = async () => {
      const video = videoRef.current;
      if (stopped || !video) return;
      if (video.readyState >= 2) {
        const codes = await detector.detect(video).catch(() => []);
        const code = codes.map((c) => extractVanCode(c.rawValue)).find(Boolean);
        if (code) {
          onDetected(code);
          return;
        }
      }
      timer = window.setTimeout(scan, SCAN_INTERVAL_MS);
    };

    setFailed(false);
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((media) => {
        stream = media;
        if (stopped) return media.getTracks().forEach((track) => track.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = media;
          void videoRef.current.play();
        }
        void scan();
      })
      .catch(() => setFailed(true));

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open, onDetected]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t.van.scanner.title}
      description={t.van.scanner.text}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t.van.scanner.cancel}
        </Button>
      }
    >
      {failed ? (
        <Alert tone="warning">{t.van.scanner.denied}</Alert>
      ) : (
        <div className="relative overflow-hidden rounded-md bg-ink">
          <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-[18%] rounded-md border-4 border-surface/80" />
        </div>
      )}
    </Modal>
  );
}
