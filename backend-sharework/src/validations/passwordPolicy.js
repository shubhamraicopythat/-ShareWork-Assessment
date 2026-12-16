// New-password policy for signup and reset. Login must not use this schema.
// bcryptjs only consumes the first 72 UTF-8 bytes. Reject longer secrets here
// so new passwords are never stored as a silent prefix of what the user typed.
// A password may be at most 128 characters and at most 72 UTF-8 bytes.

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_MAX_UTF8_BYTES = 72;

export const PASSWORD_REQUIRED = 'Password is required.';
export const PASSWORD_POLICY_MESSAGE = 'Password does not meet the requirements.';
export const PASSWORD_GUIDANCE = '12+ characters · Uppercase · Lowercase · Number · Symbol';

const HAS_UPPER = /[A-Z]/;
const HAS_LOWER = /[a-z]/;
const HAS_DIGIT = /[0-9]/;
const HAS_WHITESPACE = /\s/;
// Any non-alphanumeric character. Whitespace is rejected on its own, so a space
// does not count as the required symbol.
const HAS_SYMBOL = /[^A-Za-z0-9]/;

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password123!',
  'password@123',
  'password@1234',
  '12345678',
  '123456789',
  '1234567890',
  '123456789012',
  'qwertyui',
  'qwerty123',
  'qwerty123456!',
  'qwerty@12345',
  'letmein1',
  'letmein123!',
  'welcome1',
  'welcome123!',
  'welcome@123',
  'admin123',
  'admin123456!',
  'admin@123456',
  'iloveyou',
  'iloveyou123!',
  'sunshine1',
  'sunshine123!',
  'princess1',
  'princess123!',
  'football1',
  'football123!',
  'abc12345',
  'abc123456789!',
  'changeme123!',
  'changeme@123',
]);

export const utf8Size = (value) => new TextEncoder().encode(value).length;

export const newPasswordIssue = (password) => {
  if (typeof password !== 'string' || password.length === 0) {
    return PASSWORD_REQUIRED;
  }
  if (
    HAS_WHITESPACE.test(password) ||
    password.length < PASSWORD_MIN_LENGTH ||
    password.length > PASSWORD_MAX_LENGTH ||
    utf8Size(password) > PASSWORD_MAX_UTF8_BYTES ||
    !HAS_UPPER.test(password) ||
    !HAS_LOWER.test(password) ||
    !HAS_DIGIT.test(password) ||
    !HAS_SYMBOL.test(password) ||
    COMMON_PASSWORDS.has(password.toLowerCase())
  ) {
    return PASSWORD_POLICY_MESSAGE;
  }
  return null;
};
