import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

const RESET_CODE = '592841';
const PLANTED_CODE = '102938';
const WRONG_CODE = '000000';
const NEXT_PASSWORD = 'Stable-horse-2';
const INITIAL_PASSWORD = 'Initial-horse-2';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5092';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTOTPRESET01';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretotpreset';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_otp_reset';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001/';
process.env.DEV_OTP = RESET_CODE;
delete process.env.MVP_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment, liveEmailAttemptCount } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const User = (await import('../../src/models/User.js')).default;
const { hashPassword, comparePassword } = await import('../../src/utils/password.js');
const { hashOtp, isOtpExpired, OTP_MAX_ATTEMPTS, OTP_MAX_RESENDS, OTP_RESEND_WINDOW_MS, OTP_SELECT } = await import(
  '../../src/utils/otp.js'
);

let passed = 0;
const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

const absent = (value) => value == null || value === '';

const post = async (base, path, body) => {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  return { status: response.status, json };
};

const loadReset = (email) => User.findOne({ email }).select(`${OTP_SELECT} +passwordHash`);

await connectDb();
const passwordHash = await hashPassword(INITIAL_PASSWORD);
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

const makeUser = async (label) => {
  const email = `${label}@example.com`;
  await User.create({
    name: 'Reset User',
    email,
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  return email;
};

try {
  const successEmail = await makeUser('otp-success');
  const issued = await post(base, '/api/auth/forgot-password', { email: successEmail });
  assert.equal(issued.status, 200);
  assert.equal(issued.json.message, 'OTP sent');
  assert.equal(JSON.stringify(issued.json).includes(RESET_CODE), false);
  const beforeReset = await loadReset(successEmail);
  assert.equal(absent(beforeReset.resetOtp), false);
  assert.equal(beforeReset.resetOtpExpiry.getTime() > Date.now(), true);
  assert.equal(beforeReset.resetOtpAttempts, 0);

  const updated = await post(base, '/api/auth/reset-password', {
    email: successEmail,
    otp: RESET_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.message, 'Password updated');
  assert.equal(JSON.stringify(updated.json).includes(RESET_CODE), false);
  assert.equal(JSON.stringify(updated.json).includes(NEXT_PASSWORD), false);
  const cleared = await loadReset(successEmail);
  assert.equal(absent(cleared.resetOtp), true);
  assert.equal(absent(cleared.resetOtpExpiry), true);
  assert.equal(absent(cleared.resetOtpAttempts), true);
  assert.equal(absent(cleared.resetOtpLastSentAt), true);
  assert.equal(absent(cleared.resetOtpResendCount), true);
  assert.equal(await comparePassword(NEXT_PASSWORD, cleared.passwordHash), true);
  assert.equal(await comparePassword(INITIAL_PASSWORD, cleared.passwordHash), false);
  check('correct OTP before expiry updates the password and clears the reset slot');

  const reused = await post(base, '/api/auth/reset-password', {
    email: successEmail,
    otp: RESET_CODE,
    newPassword: 'Another-horse-3',
  });
  assert.equal(reused.status, 400);
  assert.equal(reused.json.message, 'Invalid OTP');
  const stillNew = await loadReset(successEmail);
  assert.equal(await comparePassword(NEXT_PASSWORD, stillNew.passwordHash), true);
  assert.equal(await comparePassword('Another-horse-3', stillNew.passwordHash), false);
  check('a consumed OTP cannot be reused');

  const wrongEmail = await makeUser('otp-wrong');
  await post(base, '/api/auth/forgot-password', { email: wrongEmail });
  const wrong = await post(base, '/api/auth/reset-password', {
    email: wrongEmail,
    otp: WRONG_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(wrong.status, 400);
  assert.equal(wrong.json.message, 'Invalid OTP');
  const afterWrong = await loadReset(wrongEmail);
  assert.equal(afterWrong.resetOtpAttempts, 1);
  assert.equal(absent(afterWrong.resetOtp), false);
  check('an incorrect OTP increments the attempt count and keeps the code');

  for (let attempt = 2; attempt < OTP_MAX_ATTEMPTS; attempt += 1) {
    const response = await post(base, '/api/auth/reset-password', {
      email: wrongEmail,
      otp: WRONG_CODE,
      newPassword: NEXT_PASSWORD,
    });
    assert.equal(response.status, 400);
    assert.equal(response.json.message, 'Invalid OTP');
  }
  const atBoundary = await loadReset(wrongEmail);
  assert.equal(atBoundary.resetOtpAttempts, OTP_MAX_ATTEMPTS - 1);
  assert.equal(absent(atBoundary.resetOtp), false);
  check('the attempt before the limit stays invalid and keeps the code');

  const locked = await post(base, '/api/auth/reset-password', {
    email: wrongEmail,
    otp: WRONG_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(locked.status, 400);
  assert.equal(locked.json.message, 'Too many attempts. Request a new code.');
  const afterLock = await loadReset(wrongEmail);
  assert.equal(absent(afterLock.resetOtp), true);
  assert.equal(absent(afterLock.resetOtpExpiry), true);
  const afterLockCorrect = await post(base, '/api/auth/reset-password', {
    email: wrongEmail,
    otp: RESET_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(afterLockCorrect.status, 400);
  assert.equal(afterLockCorrect.json.message, 'Invalid OTP');
  assert.equal(await comparePassword(NEXT_PASSWORD, afterLock.passwordHash), false);
  check('the configured attempt limit clears the OTP and rejects the correct code');

  const expiredEmail = await makeUser('otp-expired');
  await post(base, '/api/auth/forgot-password', { email: expiredEmail });
  const expiredUser = await loadReset(expiredEmail);
  expiredUser.resetOtpExpiry = new Date(Date.now());
  await expiredUser.save();
  const expired = await post(base, '/api/auth/reset-password', {
    email: expiredEmail,
    otp: RESET_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(expired.status, 400);
  assert.equal(expired.json.message, 'OTP has expired. Request a new code.');
  const afterExpiry = await loadReset(expiredEmail);
  assert.equal(absent(afterExpiry.resetOtp), true);
  assert.equal(await comparePassword(NEXT_PASSWORD, afterExpiry.passwordHash), false);
  check('a correct OTP at the expiry instant is rejected and cleared');

  const soonEmail = await makeUser('otp-soon');
  await post(base, '/api/auth/forgot-password', { email: soonEmail });
  const soonUser = await loadReset(soonEmail);
  soonUser.resetOtpExpiry = new Date(Date.now() + 60_000);
  await soonUser.save();
  const soon = await post(base, '/api/auth/reset-password', {
    email: soonEmail,
    otp: RESET_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(soon.status, 200);
  assert.equal(soon.json.message, 'Password updated');
  check('a correct OTP one minute before expiry is accepted');

  const cooldownEmail = await makeUser('otp-cooldown');
  await post(base, '/api/auth/forgot-password', { email: cooldownEmail });
  const firstHash = (await loadReset(cooldownEmail)).resetOtp;
  const cooled = await post(base, '/api/auth/resend-otp', { email: cooldownEmail, purpose: 'reset' });
  assert.equal(cooled.status, 429);
  assert.equal(cooled.json.message, 'Please wait before requesting another OTP');
  assert.equal((await loadReset(cooldownEmail)).resetOtp, firstHash);
  const forgotDuringCooldown = await post(base, '/api/auth/forgot-password', { email: cooldownEmail });
  assert.equal(forgotDuringCooldown.status, 200);
  assert.equal(forgotDuringCooldown.json.message, 'OTP sent');
  assert.equal((await loadReset(cooldownEmail)).resetOtp, firstHash);
  check('resend during cooldown keeps the current OTP and forgot-password stays generic');

  const rotateEmail = await makeUser('otp-rotate');
  const planted = await loadReset(rotateEmail);
  planted.resetOtp = await hashOtp(PLANTED_CODE);
  planted.resetOtpExpiry = new Date(Date.now() + 60_000);
  planted.resetOtpAttempts = 0;
  planted.resetOtpLastSentAt = new Date(Date.now() - 46_000);
  planted.resetOtpResendCount = 1;
  planted.resetOtpResendWindowStart = new Date();
  await planted.save();
  const plantedHash = planted.resetOtp;
  const rotated = await post(base, '/api/auth/resend-otp', { email: rotateEmail, purpose: 'reset' });
  assert.equal(rotated.status, 200);
  assert.equal(rotated.json.message, 'OTP sent');
  const afterRotate = await loadReset(rotateEmail);
  assert.equal(afterRotate.resetOtp === plantedHash, false);
  assert.equal(afterRotate.resetOtpAttempts, 0);
  const oldCode = await post(base, '/api/auth/reset-password', {
    email: rotateEmail,
    otp: PLANTED_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(oldCode.status, 400);
  assert.equal(oldCode.json.message, 'Invalid OTP');
  const newCode = await post(base, '/api/auth/reset-password', {
    email: rotateEmail,
    otp: RESET_CODE,
    newPassword: NEXT_PASSWORD,
  });
  assert.equal(newCode.status, 200);
  assert.equal(absent((await loadReset(rotateEmail)).resetOtp), true);
  check('resend replaces the stored OTP so the previous code is rejected');

  const limitEmail = await makeUser('otp-limit');
  const limited = await loadReset(limitEmail);
  limited.resetOtp = await hashOtp(RESET_CODE);
  limited.resetOtpExpiry = new Date(Date.now() + 60_000);
  limited.resetOtpAttempts = 0;
  limited.resetOtpLastSentAt = new Date(Date.now() - 46_000);
  limited.resetOtpResendCount = OTP_MAX_RESENDS;
  limited.resetOtpResendWindowStart = new Date();
  await limited.save();
  const limitedHash = limited.resetOtp;
  const overLimit = await post(base, '/api/auth/resend-otp', { email: limitEmail, purpose: 'reset' });
  assert.equal(overLimit.status, 429);
  assert.equal(overLimit.json.message, 'Too many OTP requests. Try again later.');
  assert.equal((await loadReset(limitEmail)).resetOtp, limitedHash);

  const windowUser = await loadReset(limitEmail);
  windowUser.resetOtpResendWindowStart = new Date(Date.now() - OTP_RESEND_WINDOW_MS - 1000);
  windowUser.resetOtpLastSentAt = new Date(Date.now() - 46_000);
  await windowUser.save();
  const afterWindow = await post(base, '/api/auth/resend-otp', { email: limitEmail, purpose: 'reset' });
  assert.equal(afterWindow.status, 200);
  const reopened = await loadReset(limitEmail);
  assert.equal(reopened.resetOtpResendCount, 1);
  assert.equal(reopened.resetOtp === limitedHash, false);
  check('the resend cap holds inside the window and resets after the window');

  const instant = new Date(1_700_000_000_000);
  const realNow = Date.now;
  Date.now = () => instant.getTime();
  try {
    assert.equal(isOtpExpired(instant), true);
    assert.equal(isOtpExpired(new Date(instant.getTime() + 1)), false);
    assert.equal(isOtpExpired(new Date(instant.getTime() - 1)), true);
    assert.equal(isOtpExpired(null), true);
  } finally {
    Date.now = realNow;
  }
  check('expiry is rejected at the exact instant and accepted one millisecond before');

  assert.equal(liveEmailAttemptCount(), 0);
  check('password reset did not call the live email transport');

  console.log(`${passed} password-reset OTP checks passed`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
