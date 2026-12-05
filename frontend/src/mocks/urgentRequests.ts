/**
 * MOCK BACKEND (synthetic) for urgent requests. Requests live in
 * sessionStorage; each one moves to the next stage every 45 seconds so the
 * live status page visibly progresses during a demo.
 */
import type { UrgentRequestInput, UrgentRequestStatus } from "@/features/urgent-request/types";
import { REQUEST_STAGES } from "@/features/urgent-request/types";
import { MOCK_HOSPITALS } from "./hospitals";

const STORE_KEY = "bb.mock.urgent";
const STAGE_SECONDS = 45;

interface StoredRequest {
  input: UrgentRequestInput;
  createdAt: number;
}

/** Demo request that is always available (created ~1 minute before first view). */
export const DEMO_REQUEST_CODE = `UR-${new Date().getFullYear()}-00042`;

function readStore(): Record<string, StoredRequest> {
  try {
    return JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "{}") as Record<string, StoredRequest>;
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, StoredRequest>) {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    /* storage disabled: requests last until reload */
  }
}

function ensureDemo(store: Record<string, StoredRequest>) {
  if (store[DEMO_REQUEST_CODE]) return;
  store[DEMO_REQUEST_CODE] = {
    createdAt: Date.now() - 60_000,
    input: {
      hospital_id: "kasr-alainy",
      ward: "ICU",
      blood_group: "O-",
      component: "rbc",
      units: 4,
      urgency: "critical",
      needed_by: new Date(Date.now() + 5 * 3600_000).toISOString(),
      patient_ref: "KA-2291",
      notes: "",
      contact_name: "Dr. Demo",
      contact_phone: "01000000000",
      doctor_confirmed: true,
    },
  };
  writeStore(store);
}

/** Save a new request; returns its tracking code. */
export function createMockRequest(input: UrgentRequestInput): string {
  const store = readStore();
  ensureDemo(store);
  const code = `UR-${new Date().getFullYear()}-${String(10000 + Object.keys(store).length * 137).slice(-5)}`;
  store[code] = { input, createdAt: Date.now() };
  writeStore(store);
  return code;
}

/** Current status, computed from elapsed time; null if the code is unknown. */
export function mockRequestStatus(code: string): UrgentRequestStatus | null {
  const store = readStore();
  ensureDemo(store);
  const saved = store[code];
  if (!saved) return null;
  const elapsed = (Date.now() - saved.createdAt) / 1000;
  const reached = Math.min(REQUEST_STAGES.length - 1, Math.floor(elapsed / STAGE_SECONDS));
  const stage = REQUEST_STAGES[reached] ?? "received";
  const units = saved.input.units;
  const hospital = MOCK_HOSPITALS.find((h) => h.id === saved.input.hospital_id)?.name ?? { en: "Hospital", ar: "مستشفى" };
  return {
    code,
    hospital,
    blood_group: saved.input.blood_group,
    component: saved.input.component,
    urgency: saved.input.urgency,
    units_requested: units,
    units_ready: reached >= 3 ? units : reached === 2 ? Math.floor(units / 2) : 0,
    stage,
    rejected: false,
    history: REQUEST_STAGES.slice(0, reached + 1).map((s, i) => ({
      stage: s,
      at: new Date(saved.createdAt + i * STAGE_SECONDS * 1000).toISOString(),
    })),
    updated_at: new Date().toISOString(),
  };
}
