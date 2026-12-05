/**
 * useForm: tiny typed form state with inline validation (no extra dependency).
 *
 * - Errors appear after a field is blurred or after the first submit, never
 *   while the user is still typing their first attempt (less noise).
 * - `validate` returns ValidationCodes; the UI translates them.
 * - Server field errors (e.g. "national ID already registered") can be merged in.
 */
import { useCallback, useMemo, useState, type FormEvent } from "react";
import type { ValidationCode } from "./validation";

export type FormErrors<V> = Partial<Record<keyof V, ValidationCode | string>>;

export interface UseFormOptions<V> {
  initial: V;
  /** Validate all values; return a code per invalid field. */
  validate: (values: V) => FormErrors<V>;
}

export interface UseFormResult<V> {
  values: V;
  /** Errors to display now (touched or submitted fields only). */
  errors: FormErrors<V>;
  setValue: <K extends keyof V>(field: K, value: V[K]) => void;
  /** Mark a field as visited (call from onBlur). */
  touch: (field: keyof V) => void;
  /** Errors from the server (codes or raw messages), shown until the field changes. */
  setServerErrors: (errors: FormErrors<V>) => void;
  /** Form onSubmit: validates everything, focuses the first invalid field, calls `onValid`. */
  handleSubmit: (onValid: (values: V) => void) => (event: FormEvent<HTMLFormElement>) => void;
  /** True when the current values pass validation. */
  isValid: boolean;
  reset: () => void;
}

/** Manage values, touched state and errors for one form. */
export function useForm<V extends object>({ initial, validate }: UseFormOptions<V>): UseFormResult<V> {
  const [values, setValues] = useState<V>(initial);
  const [touched, setTouched] = useState<Partial<Record<keyof V, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<FormErrors<V>>({});

  const allErrors = useMemo(() => validate(values), [validate, values]);

  const errors = useMemo(() => {
    const visible: FormErrors<V> = {};
    (Object.keys(allErrors) as (keyof V)[]).forEach((field) => {
      if (submitted || touched[field]) visible[field] = allErrors[field];
    });
    return { ...visible, ...serverErrors };
  }, [allErrors, serverErrors, submitted, touched]);

  const setValue = useCallback(<K extends keyof V>(field: K, value: V[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    setServerErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }, []);

  const touch = useCallback((field: keyof V) => setTouched((current) => ({ ...current, [field]: true })), []);

  const handleSubmit = useCallback(
    (onValid: (values: V) => void) => (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitted(true);
      if (Object.keys(allErrors).length > 0) {
        // Move focus to the first invalid control so keyboard and screen-reader users land on it.
        const form = event.currentTarget;
        requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
        return;
      }
      onValid(values);
    },
    [allErrors, values],
  );

  const reset = useCallback(() => {
    setValues(initial);
    setTouched({});
    setSubmitted(false);
    setServerErrors({});
  }, [initial]);

  return {
    values,
    errors,
    setValue,
    touch,
    setServerErrors,
    handleSubmit,
    isValid: Object.keys(allErrors).length === 0,
    reset,
  };
}
