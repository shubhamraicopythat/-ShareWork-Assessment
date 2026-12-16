import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

const DEV_CODE = '246810';
const PASSWORD = 'Stable-horse-2';
const CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5094';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTGOOGLE0001';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretgoogle';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_google_oauth';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001';
process.env.DEV_OTP = DEV_CODE;
process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
process.env.PAYMENTS_ENABLED = 'false';
process.env.RAZORPAY_MODE = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_sharework_local';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_key_secret_value';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_razorpay_webhook_secret';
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
const CustomerProfile = (await import('../../src/models/CustomerProfile.js')).default;
const { hashPassword, comparePassword } = await import('../../src/utils/password.js');
const { setGoogleIdTokenVerifier } = await import('../../src/services/googleIdentity.js');

const tokens = new Map();

setGoogleIdTokenVerifier(async (credential) => {
  if (credential === 'bad-signature') {
    throw new Error('invalid signature');
  }
  const payload = tokens.get(credential);
  if (!payload) {
    throw new Error('unknown credential');
  }
  return payload;
});

let passed = 0;
const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

const mint = (id, overrides = {}) => {
  tokens.set(id, {
    iss: 'https://accounts.google.com',
    aud: CLIENT_ID,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: `sub-${id}`,
    email: `${id}@gmail.com`,
    email_verified: true,
    name: 'Aarav Sharma',
    ...overrides,
  });
  return id;
};

const post = async (base, path, body) => {
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  return { status: response.status, json };
};

const rawUser = (email) => User.collection.findOne({ email });
const loadUser = (email) => User.findOne({ email }).select('+passwordHash +otp');

await connectDb();
const passwordHash = await hashPassword(PASSWORD);
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

try {
  await User.init();
  const indexes = await User.collection.indexes();
  const googleIndex = indexes.find((item) => item.name === 'googleId_1');
  assert.ok(googleIndex, 'googleId_1 index exists');
  assert.equal(googleIndex.unique, true);
  assert.equal(googleIndex.sparse, true);
  assert.deepEqual(googleIndex.key, { googleId: 1 });
  check('googleId_1 is a unique sparse index');

  const blank = await User.create({
    name: 'Password Only',
    email: 'blank-google@example.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
    googleId: '',
  });
  const blankRaw = await User.collection.findOne({ _id: blank._id });
  assert.equal(Object.prototype.hasOwnProperty.call(blankRaw, 'googleId'), false);
  const nulled = await User.create({
    name: 'Password Only',
    email: 'null-google@example.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
    googleId: null,
  });
  const nullRaw = await User.collection.findOne({ _id: nulled._id });
  assert.equal(Object.prototype.hasOwnProperty.call(nullRaw, 'googleId'), false);
  check('empty and null googleId values are omitted');

  const createdId = mint('new-gmail');
  const created = await post(base, '/api/auth/google', { credential: createdId });
  assert.equal(created.status, 200);
  assert.equal(created.json.created, true);
  assert.equal(created.json.user.role, 'customer');
  assert.equal(created.json.user.isVerified, true);
  assert.equal(typeof created.json.token, 'string');
  assert.equal(typeof created.json.refreshToken, 'string');
  const createdRow = await loadUser('new-gmail@gmail.com');
  assert.equal(createdRow.googleId, 'sub-new-gmail');
  assert.equal(createdRow.passwordHash, undefined);
  assert.equal(createdRow.isVerified, true);
  assert.equal(await CustomerProfile.countDocuments({ userId: createdRow._id }), 1);
  const again = await post(base, '/api/auth/google', { credential: createdId });
  assert.equal(again.status, 200);
  assert.equal(again.json.user.id, created.json.user.id);
  assert.equal(again.json.created, undefined);
  assert.equal(await User.countDocuments({ email: 'new-gmail@gmail.com' }), 1);
  assert.equal(await CustomerProfile.countDocuments({ userId: createdRow._id }), 1);
  check('authoritative Gmail create returns tokens once and signs in again');

  const mailId = mint('googlemail', { email: 'person@googlemail.com', sub: 'sub-googlemail' });
  const mail = await post(base, '/api/auth/google', { credential: mailId });
  assert.equal(mail.status, 200);
  assert.equal(mail.json.created, true);
  assert.equal((await loadUser('person@googlemail.com')).isVerified, true);
  check('googlemail.com is authoritative');

  const workspaceId = mint('workspace', {
    email: 'ada@workspace.test',
    sub: 'sub-workspace',
    hd: 'workspace.test',
  });
  const workspace = await post(base, '/api/auth/google', { credential: workspaceId });
  assert.equal(workspace.status, 200);
  assert.equal(workspace.json.user.isVerified, true);
  assert.equal(typeof workspace.json.token, 'string');
  check('Workspace hd that matches the email domain is authoritative');

  const thirdId = mint('outlook-new', {
    email: 'new.person@outlook.com',
    sub: 'sub-outlook-new',
    name: 'New Person',
  });
  const third = await post(base, '/api/auth/google', { credential: thirdId });
  assert.equal(third.status, 200);
  assert.equal(third.json.created, true);
  assert.equal(third.json.requiresVerification, true);
  assert.equal(third.json.token, undefined);
  assert.equal(third.json.refreshToken, undefined);
  const thirdRow = await loadUser('new.person@outlook.com');
  assert.equal(thirdRow.isVerified, false);
  assert.equal(thirdRow.googleId, 'sub-outlook-new');
  assert.ok(thirdRow.otp);
  const verified = await post(base, '/api/auth/verify-otp', {
    email: 'new.person@outlook.com',
    otp: DEV_CODE,
  });
  assert.equal(verified.status, 200);
  assert.equal(verified.json.verified, true);
  assert.equal(typeof verified.json.token, 'string');
  assert.equal((await loadUser('new.person@outlook.com')).isVerified, true);
  check('non-authoritative create waits for the existing verify OTP before tokens');

  await User.create({
    name: 'Existing Customer',
    email: 'existing@gmail.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  await CustomerProfile.create({ userId: (await User.findOne({ email: 'existing@gmail.com' }))._id });
  const beforeHash = (await loadUser('existing@gmail.com')).passwordHash;
  const linkId = mint('existing', { email: 'existing@gmail.com', sub: 'sub-existing' });
  const linked = await post(base, '/api/auth/google', { credential: linkId });
  assert.equal(linked.status, 200);
  assert.equal(typeof linked.json.token, 'string');
  assert.equal(linked.json.user.role, 'customer');
  const linkedRow = await loadUser('existing@gmail.com');
  assert.equal(linkedRow.googleId, 'sub-existing');
  assert.equal(linkedRow.passwordHash, beforeHash);
  assert.equal(await comparePassword(PASSWORD, linkedRow.passwordHash), true);
  const stillPassword = await post(base, '/api/auth/login', {
    email: 'existing@gmail.com',
    password: PASSWORD,
  });
  assert.equal(stillPassword.status, 200);
  assert.equal(typeof stillPassword.json.token, 'string');
  check('verified Gmail customer links without replacing the password');

  await User.create({
    name: 'Unverified Gmail',
    email: 'unverified@gmail.com',
    passwordHash,
    role: 'customer',
    isVerified: false,
    otp: 'pending',
    otpExpiry: new Date(Date.now() + 60_000),
  });
  const unverifiedId = mint('unverified-gmail', {
    email: 'unverified@gmail.com',
    sub: 'sub-unverified-gmail',
  });
  const unverified = await post(base, '/api/auth/google', { credential: unverifiedId });
  assert.equal(unverified.status, 200);
  assert.equal(typeof unverified.json.token, 'string');
  const unverifiedRow = await loadUser('unverified@gmail.com');
  assert.equal(unverifiedRow.isVerified, true);
  assert.equal(unverifiedRow.googleId, 'sub-unverified-gmail');
  assert.equal(unverifiedRow.otp, undefined);
  check('authoritative Google verifies an existing unverified Gmail customer');

  await User.create({
    name: 'Outlook Customer',
    email: 'owner@outlook.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const outlookId = mint('outlook-owner', { email: 'owner@outlook.com', sub: 'sub-outlook-owner' });
  const held = await post(base, '/api/auth/google', { credential: outlookId });
  assert.equal(held.status, 200);
  assert.equal(held.json.linkRequired, true);
  assert.equal(held.json.token, undefined);
  const heldRow = await loadUser('owner@outlook.com');
  assert.equal(heldRow.isVerified, true);
  assert.equal(heldRow.googleId, undefined);
  const proved = await post(base, '/api/auth/google/link', {
    credential: outlookId,
    password: PASSWORD,
  });
  assert.equal(proved.status, 200);
  assert.equal(typeof proved.json.token, 'string');
  assert.equal((await loadUser('owner@outlook.com')).googleId, 'sub-outlook-owner');
  check('non-authoritative link waits for the existing password');

  await User.create({
    name: 'Code Customer',
    email: 'code@outlook.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const codeId = mint('outlook-code', { email: 'code@outlook.com', sub: 'sub-outlook-code' });
  const codeChallenge = await post(base, '/api/auth/google', { credential: codeId });
  assert.equal(codeChallenge.json.linkRequired, true);
  const sent = await post(base, '/api/auth/google/link', { credential: codeId, sendOtp: true });
  assert.equal(sent.status, 200);
  assert.equal(sent.json.requiresVerification, true);
  assert.equal(sent.json.token, undefined);
  assert.equal((await loadUser('code@outlook.com')).googleId, undefined);
  const coded = await post(base, '/api/auth/google/link', { credential: codeId, otp: DEV_CODE });
  assert.equal(coded.status, 200);
  assert.equal(typeof coded.json.token, 'string');
  const codedRow = await loadUser('code@outlook.com');
  assert.equal(codedRow.googleId, 'sub-outlook-code');
  assert.equal(codedRow.passwordHash, passwordHash);
  check('non-authoritative link accepts a ShareWork verify OTP');

  await User.create({
    name: 'Unverified Outlook',
    email: 'fresh@outlook.com',
    passwordHash,
    role: 'customer',
    isVerified: false,
  });
  const freshId = mint('fresh-outlook', { email: 'fresh@outlook.com', sub: 'sub-fresh-outlook' });
  const freshHold = await post(base, '/api/auth/google', { credential: freshId });
  assert.equal(freshHold.json.linkRequired, true);
  assert.equal((await loadUser('fresh@outlook.com')).isVerified, false);
  const freshPassword = await post(base, '/api/auth/google/link', {
    credential: freshId,
    password: PASSWORD,
  });
  assert.equal(freshPassword.status, 200);
  assert.equal(freshPassword.json.requiresVerification, true);
  assert.equal(freshPassword.json.token, undefined);
  const freshMid = await loadUser('fresh@outlook.com');
  assert.equal(freshMid.isVerified, false);
  assert.equal(freshMid.googleId, undefined);
  const freshOtp = await post(base, '/api/auth/google/link', { credential: freshId, otp: DEV_CODE });
  assert.equal(freshOtp.status, 200);
  assert.equal(typeof freshOtp.json.token, 'string');
  const freshRow = await loadUser('fresh@outlook.com');
  assert.equal(freshRow.isVerified, true);
  assert.equal(freshRow.googleId, 'sub-fresh-outlook');
  check('unverified non-authoritative customer is verified only by our OTP');

  const starId = mint('star-hd', { email: 'star@outlook.com', sub: 'sub-star', hd: '*' });
  await User.create({
    name: 'Star HD',
    email: 'star@outlook.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const star = await post(base, '/api/auth/google', { credential: starId });
  assert.equal(star.json.linkRequired, true);
  const mismatchId = mint('mismatch-hd', {
    email: 'mismatch@outlook.com',
    sub: 'sub-mismatch',
    hd: 'other.test',
  });
  await User.create({
    name: 'Mismatch HD',
    email: 'mismatch@outlook.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const mismatch = await post(base, '/api/auth/google', { credential: mismatchId });
  assert.equal(mismatch.json.linkRequired, true);
  check('hd * and a non-matching hd stay non-authoritative');

  const beforeReject = await User.countDocuments();
  const unverifiedGoogle = mint('no-verify', { email: 'no-verify@gmail.com', email_verified: false });
  const rejectedVerify = await post(base, '/api/auth/google', { credential: unverifiedGoogle });
  assert.equal(rejectedVerify.status, 401);
  assert.equal(rejectedVerify.json.message, 'Invalid email or password.');
  const wrongAud = mint('wrong-aud', { email: 'aud@gmail.com', aud: 'someone-else' });
  assert.equal((await post(base, '/api/auth/google', { credential: wrongAud })).status, 401);
  const wrongIss = mint('wrong-iss', { email: 'iss@gmail.com', iss: 'https://evil.example' });
  assert.equal((await post(base, '/api/auth/google', { credential: wrongIss })).status, 401);
  const expired = mint('expired', { email: 'expired@gmail.com', exp: Math.floor(Date.now() / 1000) - 10 });
  assert.equal((await post(base, '/api/auth/google', { credential: expired })).status, 401);
  assert.equal((await post(base, '/api/auth/google', { credential: 'bad-signature' })).status, 401);
  assert.equal(await User.countDocuments(), beforeReject);
  check('bad Google tokens are rejected and write nothing');

  await User.create({
    name: 'Provider Person',
    email: 'provider@gmail.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
  });
  const providerId = mint('provider', { email: 'provider@gmail.com', sub: 'sub-provider' });
  const providerAttempt = await post(base, '/api/auth/google', { credential: providerId });
  assert.equal(providerAttempt.status, 401);
  const providerRow = await loadUser('provider@gmail.com');
  assert.equal(providerRow.role, 'provider');
  assert.equal(providerRow.googleId, undefined);
  check('provider accounts are not signed in or linked');

  await User.create({
    name: 'Admin Person',
    email: 'admin@gmail.com',
    passwordHash,
    role: 'admin',
    isVerified: true,
  });
  const adminId = mint('admin', { email: 'admin@gmail.com', sub: 'sub-admin' });
  const adminAttempt = await post(base, '/api/auth/google', { credential: adminId });
  assert.equal(adminAttempt.status, 401);
  const adminRow = await loadUser('admin@gmail.com');
  assert.equal(adminRow.role, 'admin');
  assert.equal(adminRow.googleId, undefined);
  check('admin accounts are not signed in or linked');

  await User.create({
    name: 'Banned Customer',
    email: 'banned@gmail.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
    isBanned: true,
  });
  const bannedId = mint('banned', { email: 'banned@gmail.com', sub: 'sub-banned' });
  const banned = await post(base, '/api/auth/google', { credential: bannedId });
  assert.equal(banned.status, 403);
  assert.equal((await loadUser('banned@gmail.com')).googleId, undefined);
  check('a banned customer is refused');

  await User.create({
    name: 'Already Linked',
    email: 'linked@gmail.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
    googleId: 'sub-original',
  });
  const swapId = mint('swap', { email: 'linked@gmail.com', sub: 'sub-other' });
  const swap = await post(base, '/api/auth/google', { credential: swapId });
  assert.equal(swap.status, 401);
  assert.equal((await loadUser('linked@gmail.com')).googleId, 'sub-original');
  check('a different googleId is not replaced');

  const raceId = mint('race', { email: 'race@gmail.com', sub: 'sub-race' });
  const raced = await Promise.all([
    post(base, '/api/auth/google', { credential: raceId }),
    post(base, '/api/auth/google', { credential: raceId }),
  ]);
  assert.equal(raced.filter((item) => item.status === 200).length, 2);
  const raceRows = await User.find({ email: 'race@gmail.com' });
  assert.equal(raceRows.length, 1);
  assert.equal(await CustomerProfile.countDocuments({ userId: raceRows[0]._id }), 1);
  check('concurrent Google creates leave one customer and one profile');

  const onlyId = mint('google-only', { email: 'only@gmail.com', sub: 'sub-only' });
  const only = await post(base, '/api/auth/google', { credential: onlyId });
  assert.equal(only.status, 200);
  const passwordAttempt = await post(base, '/api/auth/login', {
    email: 'only@gmail.com',
    password: PASSWORD,
  });
  assert.equal(passwordAttempt.status, 401);
  assert.equal(passwordAttempt.json.message, 'Invalid email or password.');
  assert.equal(passwordAttempt.json.token, undefined);
  check('Google-only password login returns invalid credentials');

  assert.equal(liveEmailAttemptCount(), 0);
  check('Google tests did not call the live email transport');

  console.log(`${passed} Google OAuth checks passed`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
