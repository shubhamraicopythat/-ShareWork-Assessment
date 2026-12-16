import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

const OTP_LENGTH = 6;
const OTP_KEY_DOMAIN = 'sharework.otp.v1';

/** Derived key so OTP HMAC material is not identical to raw JWT signing secret. */
const otpHmacKey = createHmac('sha256', env.JWT_SECRET).update(OTP_KEY_DOMAIN).digest();

export const OTP_PURPOSE = Object.freeze({
  VERIFY: 'verify',
  RESET: 'reset',
});

export const OTP_COOLDOWN_SEC = 45;
export const OTP_MAX_RESENDS = 5;
export const OTP_RESEND_WINDOW_MS = 60 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export const OTP_SELECT = [
  '+otp',
  '+otpExpiry',
  '+otpAttempts',
  '+otpLastSentAt',
  '+otpResendCount',
  '+otpResendWindowStart',
  '+resetOtp',
  '+resetOtpExpiry',
  '+resetOtpAttempts',
  '+resetOtpLastSentAt',
  '+resetOtpResendCount',
  '+resetOtpResendWindowStart',
].join(' ');

const SLOTS = Object.freeze({
  [OTP_PURPOSE.VERIFY]: Object.freeze({
    hash: 'otp',
    expiry: 'otpExpiry',
    attempts: 'otpAttempts',
    lastSentAt: 'otpLastSentAt',
    resendCount: 'otpResendCount',
    resendWindowStart: 'otpResendWindowStart',
  }),
  [OTP_PURPOSE.RESET]: Object.freeze({
    hash: 'resetOtp',
    expiry: 'resetOtpExpiry',
    attempts: 'resetOtpAttempts',
    lastSentAt: 'resetOtpLastSentAt',
    resendCount: 'resetOtpResendCount',
    resendWindowStart: 'resetOtpResendWindowStart',
  }),
});

export const generateOtp = () => {
  if (env.NODE_ENV !== 'production' && env.DEV_OTP) {
    return env.DEV_OTP;
  }

  return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, '0');
};

/**
 * Short-lived OTPs use salted HMAC-SHA256 instead of bcrypt.
 * Format: `${salt}$${digest}` so resends rotate the stored hash even for fixed DEV_OTP.
 * Passwords continue to use bcrypt via password.js.
 *
 * Brute-force resistance relies on OTP_MAX_ATTEMPTS + auth/otp rate limiters
 * (6-digit space is small; bcrypt cost is not the control).
 */
export const hashOtp = async (otp) => {
  const salt = randomBytes(16).toString('hex');
  const digest = createHmac('sha256', otpHmacKey)
    .update(`${salt}:otp:${String(otp)}`)
    .digest('hex');
  return `${salt}$${digest}`;
};

export const compareOtp = async (otp, otpHash) => {
  if (!otpHash || typeof otpHash !== 'string') {
    return false;
  }

  // Reject plaintext digits and legacy bcrypt hashes ($2a$ / $2b$).
  if (/^\d{6}$/.test(otpHash) || otpHash.startsWith('$2a$') || otpHash.startsWith('$2b$')) {
    return false;
  }

  if (!otpHash.includes('$')) {
    return false;
  }

  const separator = otpHash.indexOf('$');
  const salt = otpHash.slice(0, separator);
  const expected = otpHash.slice(separator + 1);
  if (!salt || !expected || salt.length < 16 || expected.length < 32) {
    return false;
  }

  const digest = createHmac('sha256', otpHmacKey)
    .update(`${salt}:otp:${String(otp)}`)
    .digest('hex');

  const left = Buffer.from(digest);
  const right = Buffer.from(expected);
  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(left, right);
};

export const buildOtpExpiry = () =>
  new Date(Date.now() + env.OTP_EXPIRY_MIN * 60 * 1000);

export const isOtpExpired = (otpExpiry) => !otpExpiry || otpExpiry.getTime() <= Date.now();

export const getOtpSlot = (purpose) => {
  const slot = SLOTS[purpose];
  if (!slot) {
    throw new Error('Invalid OTP purpose');
  }
  return slot;
};

export const remainingCooldownSec = (user, purpose) => {
  const lastSentAt = user[getOtpSlot(purpose).lastSentAt];
  if (!lastSentAt) {
    return 0;
  }

  const wait = OTP_COOLDOWN_SEC - (Date.now() - lastSentAt.getTime()) / 1000;
  return wait > 0 ? Math.ceil(wait) : 0;
};

export const invalidateOtpValue = (user, purpose) => {
  const slot = getOtpSlot(purpose);
  user[slot.hash] = undefined;
  user[slot.expiry] = undefined;
  user[slot.attempts] = undefined;
};

export const clearOtpSlot = (user, purpose) => {
  const slot = getOtpSlot(purpose);
  user[slot.hash] = undefined;
  user[slot.expiry] = undefined;
  user[slot.attempts] = undefined;
  user[slot.lastSentAt] = undefined;
  user[slot.resendCount] = undefined;
  user[slot.resendWindowStart] = undefined;
};
