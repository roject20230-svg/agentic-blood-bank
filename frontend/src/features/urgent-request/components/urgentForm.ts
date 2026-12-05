/** Urgent-request form values, defaults and validation rules (S-08). */
import type { BloodGroup } from "@/design-system";
import type { FormErrors } from "@/lib/useForm";
import { egyptianMobile, firstError, numberInRange, required, toLatinDigits } from "@/lib/validation";
import type { BloodComponent, Urgency } from "../types";

export interface UrgentValues {
  hospitalId: string;
  ward: string;
  bloodGroup: BloodGroup | "";
  component: BloodComponent | undefined;
  units: string;
  urgency: Urgency;
  neededBy: string;
  patientRef: string;
  notes: string;
  contactName: string;
  contactPhone: string;
  confirmed: boolean;
}

/** "YYYY-MM-DDTHH:MM" in local time, the format of <input type="datetime-local">. */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function initialUrgentValues(): UrgentValues {
  return {
    hospitalId: "",
    ward: "",
    bloodGroup: "",
    component: undefined,
    units: "1",
    urgency: "urgent",
    neededBy: toLocalInput(new Date(Date.now() + 24 * 3600_000)),
    patientRef: "",
    notes: "",
    contactName: "",
    contactPhone: "",
    confirmed: false,
  };
}

export function validateUrgent(v: UrgentValues): FormErrors<UrgentValues> {
  const errors: FormErrors<UrgentValues> = {};
  const set = (field: keyof UrgentValues, code: string | null) => {
    if (code) errors[field] = code;
  };
  set("hospitalId", required(v.hospitalId));
  set("ward", required(v.ward));
  set("bloodGroup", required(v.bloodGroup));
  if (!v.component) errors.component = "required";
  set("units", numberInRange(1, 10)(toLatinDigits(v.units)));
  if (!v.neededBy) errors.neededBy = "required";
  else if (new Date(v.neededBy).getTime() <= Date.now()) errors.neededBy = "dateFuture";
  set("patientRef", required(v.patientRef));
  set("contactName", required(v.contactName));
  set("contactPhone", firstError(v.contactPhone, required, egyptianMobile));
  if (!v.confirmed) errors.confirmed = "consent";
  return errors;
}
