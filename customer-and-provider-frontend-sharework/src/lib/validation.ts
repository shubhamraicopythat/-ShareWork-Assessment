import type { CountryCode } from "libphonenumber-js/max";
import { DEFAULT_PHONE_COUNTRY, normalizePhone } from "./phone";
import { validateNewPassword } from "./passwordReset";

export const SIGN_IN_FAILURE = "Invalid email or password.";

// Same pattern as Zod 3 z.string().email() on the backend.
export const EMAIL_RE =
  /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;

export interface FieldError {
  field: string;
  message: string;
}

export interface Validated<T> {
  valid: boolean;
  value: T;
  errors: FieldError[];
}

export function validateEmail(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "Email is required.";
  if (!EMAIL_RE.test(value.trim())) return "Enter a valid email address.";
  return null;
}

export function validatePassword(value: unknown): string | null {
  if (typeof value !== "string") return "Password is required.";
  return validateNewPassword(value);
}

export function validateLoginPassword(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) return "Password is required.";
  if (value.length > 128) return "Password is too long.";
  return null;
}

export function validateName(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "Full name is required.";
  if (value.trim().length < 2) return "Name must be at least 2 characters.";
  if (value.trim().length > 60) return "Name must be 60 characters or fewer.";
  return null;
}

export function validateSkill(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "Skill is required.";
  if (value.trim().length > 40) return "Skills must be 40 characters or fewer.";
  if (!/^[A-Za-z0-9 ]+$/.test(value.trim())) {
    return "Skills may contain only letters, numbers, and spaces.";
  }
  return null;
}

export function validatePhone(
  value: unknown,
  options?: { required?: boolean; country?: CountryCode },
): string | null {
  const required = options?.required !== false;
  if (typeof value !== "string" || !value.trim()) {
    return required ? "Phone is required." : null;
  }
  const parsed = normalizePhone(value, options?.country ?? DEFAULT_PHONE_COUNTRY);
  return parsed.ok ? null : parsed.message;
}

export function validateOtp(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return "OTP is required.";
  if (!/^\d{6}$/.test(value.trim())) return "OTP must be a 6-digit code.";
  return null;
}

export function validateRole(value: unknown, allowed: readonly string[]): string | null {
  if (typeof value !== "string" || !allowed.includes(value)) {
    return "Please choose a valid role.";
  }
  return null;
}

export function validatePrice(value: unknown): string | null {
  const num = Number(value);
  if (typeof value === "string" && value.trim() === "") return "Price is required.";
  if (!Number.isFinite(num) || num <= 0) return "Enter a price greater than 0.";
  if (num > 1_000_000) return "Price is unrealistically high.";
  return null;
}

export function validatePositiveInt(value: unknown, label = "Value"): string | null {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return `${label} must be a positive number.`;
  if (!Number.isInteger(num)) return `${label} must be a whole number.`;
  return null;
}

export function validateRequired(value: unknown, label: string): string | null {
  if (typeof value !== "string" || !value.trim()) return `${label} is required.`;
  return null;
}

export function validateLength(value: unknown, label: string, max: number): string | null {
  if (typeof value !== "string" || value.trim().length > max) {
    return `${label} must be ${max} characters or fewer.`;
  }
  return null;
}

/** Returns [fieldErrorMap, cleaned] — first error per field. */
export function collect(errors: Array<{ field: string; message: string | null } | null>) {
  const map: Record<string, string> = {};
  for (const err of errors) {
    if (err && err.message && !map[err.field]) map[err.field] = err.message;
  }
  return map;
}