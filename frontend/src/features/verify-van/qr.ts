/**
 * QR helpers. Uses the browser's built-in BarcodeDetector (Chrome/Edge on
 * Android and desktop) so no QR library is downloaded; where it is missing
 * (e.g. iPhone Safari) the scan button is hidden and people type the code,
 * or simply scan the van's QR with their camera app, which opens this page
 * with ?code=… already filled in.
 */
import { VAN_CODE, normalizeCode } from "@/lib/validation";

interface DetectedBarcode {
  rawValue: string;
}

export interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

/** The native detector constructor, or null when unsupported. */
export function nativeBarcodeDetector(): BarcodeDetectorCtor | null {
  const ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  return ctor ?? null;
}

/**
 * Pull a van code out of a QR payload: either the bare code ("BB-MU-014") or a
 * link to this page ("https://…/ar/verify-a-van?code=BB-MU-014").
 */
export function extractVanCode(payload: string): string | null {
  const direct = normalizeCode(payload);
  if (VAN_CODE.test(direct)) return direct;
  try {
    const fromUrl = normalizeCode(new URL(payload).searchParams.get("code") ?? "");
    return VAN_CODE.test(fromUrl) ? fromUrl : null;
  } catch {
    return null;
  }
}
