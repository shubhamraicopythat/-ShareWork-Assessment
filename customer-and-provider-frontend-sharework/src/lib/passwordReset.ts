export const RESET_OTP_SENT =
  "If an account exists for this email, a verification code has been sent.";

export const RESET_SUCCESS = "Password updated successfully. Please sign in with your new password.";

export const PASSWORDS_MISMATCH = "Passwords do not match.";

export const PASSWORD_REQUIRED = "Password is required.";
export const PASSWORD_POLICY_MESSAGE = "Password does not meet the requirements.";
export const PASSWORD_GUIDANCE = "12+ characters · Uppercase · Lowercase · Number · Symbol";
export const PASSWORD_REQUIREMENT = PASSWORD_POLICY_MESSAGE;
export const SIGN_IN_FAILURE = "Invalid email or password.";

const HAS_UPPER = /[A-Z]/;
const HAS_LOWER = /[a-z]/;
const HAS_DIGIT = /[0-9]/;
const HAS_WHITESPACE = /\s/;
const HAS_SYMBOL = /[^A-Za-z0-9]/;

const COMMON_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "password123!",
  "password@123",
  "password@1234",
  "12345678",
  "123456789",
  "1234567890",
  "123456789012",
  "qwertyui",
  "qwerty123",
  "qwerty123456!",
  "qwerty@12345",
  "letmein1",
  "letmein123!",
  "welcome1",
  "welcome123!",
  "welcome@123",
  "admin123",
  "admin123456!",
  "admin@123456",
  "iloveyou",
  "iloveyou123!",
  "sunshine1",
  "sunshine123!",
  "princess1",
  "princess123!",
  "football1",
  "football123!",
  "abc12345",
  "abc123456789!",
  "changeme123!",
  "changeme@123",
]);

export function validateNewPassword(password: string): string | null {
  if (typeof password !== "string" || password.length === 0) return PASSWORD_REQUIRED;
  if (
    HAS_WHITESPACE.test(password) ||
    password.length < 12 ||
    password.length > 128 ||
    new TextEncoder().encode(password).length > 72 ||
    !HAS_UPPER.test(password) ||
    !HAS_LOWER.test(password) ||
    !HAS_DIGIT.test(password) ||
    !HAS_SYMBOL.test(password) ||
    COMMON_PASSWORDS.has(password.toLowerCase())
  ) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return null;
}

type ResetErrorLike = {
  message?: string;
  status?: number;
  retryAfterSeconds?: number;
  fields?: Record<string, string>;
};

export function mapResetOtpError(err: ResetErrorLike): string {
  const message = err.message ?? "";
  const wait = err.retryAfterSeconds;

  if (/expired/i.test(message)) {
    return "This code has expired. Please request a new code.";
  }
  if (/too many attempts/i.test(message)) {
    return "Too many incorrect attempts. Please request a new code.";
  }
  if (/invalid otp/i.test(message)) {
    return "Invalid verification code. Please try again.";
  }
  if (err.status === 429 || /please wait before requesting/i.test(message) || /too many otp requests/i.test(message) || /too many authentication/i.test(message)) {
    if (typeof wait === "number" && wait > 0) {
      return `Please wait ${wait} seconds before requesting another code.`;
    }
    if (/too many otp requests/i.test(message) || /too many authentication/i.test(message)) {
      return "Too many OTP requests. Try again later.";
    }
    return "Please wait before requesting another code.";
  }

  return message || "Something went wrong. Try again.";
}

export function mapResetPasswordError(err: ResetErrorLike): string {
  const message = err.message ?? "";
  if (/expired|too many attempts|invalid otp|please wait|too many otp|too many authentication/i.test(message) || err.status === 429) {
    return mapResetOtpError(err);
  }
  const fieldMessage = err.fields?.newPassword;
  if (typeof fieldMessage === "string" && fieldMessage.length > 12) {
    return fieldMessage;
  }
  if (fieldMessage || /validation failed/i.test(message) || /requirements/i.test(message)) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return message || "Something went wrong. Try again.";
}

export function validateResetPasswords(password: string, confirm: string): { password?: string; confirm?: string } {
  const errors: { password?: string; confirm?: string } = {};
  const passwordError = validateNewPassword(password);
  if (passwordError) errors.password = passwordError;
  if (!confirm) {
    errors.confirm = "Confirm your password.";
  } else if (password !== confirm) {
    errors.confirm = PASSWORDS_MISMATCH;
  }
  return errors;
}
