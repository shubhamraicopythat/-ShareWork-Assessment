// Same pattern as Zod 3 z.string().email() in the backend.
export const EMAIL_RE =
  /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;

export function validateEmail(value) {
  if (typeof value !== "string" || !value.trim()) return "Email is required.";
  if (!EMAIL_RE.test(value.trim())) return "Enter a valid email address.";
  return "";
}

export const SIGN_IN_FAILURE = "Invalid email or password.";

export function validateLoginPassword(value) {
  if (typeof value !== "string" || value.length === 0) return "Password is required.";
  if (value.length > 128) return "Password is too long.";
  return "";
}
