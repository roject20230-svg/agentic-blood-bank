/**
 * Donor sign-up form: values, validation rules and conversion to the API payload.
 */
import { useMutation } from "@tanstack/react-query";
import type { BloodGroup } from "@/design-system";
import { useForm, type FormErrors } from "@/lib/useForm";
import {
  donorAgeFromNationalId,
  egyptianMobile,
  email,
  firstError,
  minLength,
  nationalId,
  normalizeEgyptianMobile,
  password,
  required,
  toLatinDigits,
} from "@/lib/validation";
import { donorsApi } from "../api";
import type { ContactChannel, DonorRegistration, Sex } from "../types";

export interface SignupValues {
  fullName: string;
  nationalId: string;
  phone: string;
  email: string;
  sex: Sex | undefined;
  governorate: string;
  bloodGroup: BloodGroup | "unknown" | "";
  channel: ContactChannel;
  username: string;
  password: string;
  confirmPassword: string;
  consent: boolean;
  privacy: boolean;
}

export const INITIAL_SIGNUP: SignupValues = {
  fullName: "",
  nationalId: "",
  phone: "",
  email: "",
  sex: undefined,
  governorate: "",
  bloodGroup: "",
  channel: "whatsapp",
  username: "",
  password: "",
  confirmPassword: "",
  consent: false,
  privacy: false,
};

/** All sign-up rules in one place (mirrored by the backend serializer in Phase 3). */
export function validateSignup(v: SignupValues): FormErrors<SignupValues> {
  const errors: FormErrors<SignupValues> = {};
  const set = (field: keyof SignupValues, code: string | null) => {
    if (code) errors[field] = code;
  };
  set("fullName", firstError(v.fullName, required, minLength(6)));
  set("nationalId", firstError(v.nationalId, required, nationalId, donorAgeFromNationalId));
  set("phone", firstError(v.phone, required, egyptianMobile));
  // Email becomes required when the donor wants messages by email (FR-10).
  set("email", v.channel === "email" ? firstError(v.email, required, email) : email(v.email));
  if (!v.sex) errors.sex = "required";
  set("governorate", required(v.governorate));
  set("bloodGroup", required(v.bloodGroup));
  set("username", firstError(v.username, required, minLength(3)) ?? (/^[a-zA-Z0-9_.]+$/.test(v.username) ? null : "minLength"));
  set("password", firstError(v.password, required, password));
  if (!errors.password && v.confirmPassword !== v.password) errors.confirmPassword = "passwordMatch";
  if (!v.consent) errors.consent = "consent";
  if (!v.privacy) errors.privacy = "consent";
  return errors;
}

/** Shape the API expects: normalised digits, canonical phone, null for unknown group. */
export function toRegistration(v: SignupValues): DonorRegistration {
  return {
    full_name: v.fullName.trim(),
    national_id: toLatinDigits(v.nationalId).trim(),
    phone: normalizeEgyptianMobile(v.phone),
    email: v.email.trim(),
    sex: v.sex ?? "male",
    governorate: v.governorate,
    blood_group: v.bloodGroup === "unknown" || v.bloodGroup === "" ? null : v.bloodGroup,
    channel: v.channel,
    consent_messages: v.consent,
    username: v.username.trim(),
    password: v.password,
  };
}

/** Form state + the register mutation. */
export function useDonorSignupForm() {
  const form = useForm({ initial: INITIAL_SIGNUP, validate: validateSignup });
  const register = useMutation({ mutationFn: donorsApi.register });
  return { form, register };
}
