import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

const DEV_CODE = '246810';
const PASSWORD = 'Horse-battery-1';
const CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5098';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTONBOARD0001';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretonboard';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_provider_onboarding';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001';
process.env.DEV_OTP = DEV_CODE;
process.env.GOOGLE_CLIENT_ID = CLIENT_ID;
process.env.PAYMENTS_ENABLED = 'false';
delete process.env.MVP_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment } = await import('../../src/services/email/liveTransport.js');
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const User = (await import('../../src/models/User.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const StoredFile = (await import('../../src/models/StoredFile.js')).default;
const { hashPassword } = await import('../../src/utils/password.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { setGoogleIdTokenVerifier } = await import('../../src/services/googleIdentity.js');

const tokens = new Map();
setGoogleIdTokenVerifier(async (credential) => {
  const payload = tokens.get(credential);
  if (!payload) throw new Error('unknown credential');
  return payload;
});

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

let passed = 0;
const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  'base64',
);
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

const request = async (base, path, { method = 'GET', token, body, form } = {}) => {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${base}${path}`, { method, headers, body: payload });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
};

const fileForm = (field, buffer, type, name) => {
  const form = new FormData();
  form.append(field, new Blob([buffer], { type }), name);
  return form;
};

await connectDb();
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const signup = (body) => request(base, '/api/auth/signup', { method: 'POST', body });
const verify = (email) => request(base, '/api/auth/verify-otp', { method: 'POST', body: { email, otp: DEV_CODE } });

try {
  const customer = await signup({
    name: 'Aarav Sharma',
    email: 'customer.onboard@example.com',
    phone: '9876543210',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(customer.status, 201);
  assert.equal(customer.json.requiresVerification, true);
  assert.equal(customer.json.user.role, 'customer');
  const customerVerified = await verify('customer.onboard@example.com');
  assert.equal(customerVerified.status, 200);
  assert.equal(customerVerified.json.user.isVerified, true);
  assert.ok(customerVerified.json.token);
  check('customer signup and OTP are unchanged');

  const provider = await signup({
    name: 'Priya Nair',
    email: 'provider.onboard@example.com',
    password: PASSWORD,
    role: 'provider',
    phone: '9999999999',
    categories: ['Mobile App Development'],
  });
  assert.equal(provider.status, 201, JSON.stringify(provider.json));
  assert.equal(provider.json.user.role, 'provider');
  assert.equal(provider.json.user.isVerified, false);
  assert.equal(provider.json.requiresVerification, true);
  assert.equal(provider.json.token, undefined);
  const providerUser = await User.findOne({ email: 'provider.onboard@example.com' }).lean();
  assert.equal(providerUser.phone ?? '', '');
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 0);
  check('provider email signup creates a user only');

  const unverifiedToken = signAccessToken(providerUser);
  const earlyDraft = await request(base, '/api/provider/onboarding/draft', { token: unverifiedToken });
  assert.equal(earlyDraft.status, 403);
  check('unverified providers cannot use the draft');

  const verified = await verify('provider.onboard@example.com');
  assert.equal(verified.status, 200, JSON.stringify(verified.json));
  assert.equal(verified.json.user.isVerified, true);
  assert.ok(verified.json.token);
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 0);
  const token = verified.json.token;
  check('provider OTP verification issues tokens and still has no profile');

  const customerDraft = await request(base, '/api/provider/onboarding/draft', {
    token: customerVerified.json.token,
  });
  assert.equal(customerDraft.status, 403);
  check('customers cannot use provider draft endpoints');

  const empty = await request(base, '/api/provider/onboarding/draft', { token });
  assert.equal(empty.status, 200);
  assert.equal(empty.json.account.email, 'provider.onboard@example.com');
  const partial = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { section: 'service', location: 'Pune', categories: ['Mobile App Development'] },
  });
  assert.equal(partial.status, 200, JSON.stringify(partial.json));
  assert.equal(partial.json.draft.location, 'Pune');
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 0);
  const again = await request(base, '/api/provider/onboarding/draft', { token });
  assert.equal(again.json.draft.location, 'Pune');
  assert.equal(again.json.draft.section, 'service');
  check('draft save and restore keep partial answers without a profile');

  const tamper = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { role: 'admin', isVerified: false, email: 'other@example.com' },
  });
  assert.equal(tamper.status, 400);
  const untampered = await User.findById(providerUser._id).lean();
  assert.equal(untampered.role, 'provider');
  assert.equal(untampered.email, 'provider.onboard@example.com');
  assert.equal(untampered.isVerified, true);
  check('draft updates cannot change role, email, or verification');

  const avatar = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token,
    form: fileForm('avatar', png, 'image/png', 'a.png'),
  });
  assert.equal(avatar.status, 201, JSON.stringify(avatar.json));
  assert.match(avatar.json.avatar, /\/api\/files\//);
  assert.ok(avatar.json.fileId);
  const avatarFile = await StoredFile.findById(avatar.json.fileId).lean();
  assert.equal(String(avatarFile.ownerId), String(providerUser._id));
  assert.equal(avatarFile.kind, 'avatar');
  check('avatar upload works before a provider profile exists');

  const savedAvatar = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { avatarFileId: avatar.json.fileId },
  });
  assert.equal(savedAvatar.status, 200, JSON.stringify(savedAvatar.json));

  const replacement = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token,
    form: fileForm('avatar', png, 'image/png', 'b.png'),
  });
  const replaced = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { avatarFileId: replacement.json.fileId },
  });
  assert.equal(replaced.status, 200, JSON.stringify(replaced.json));
  assert.equal(await StoredFile.findById(avatar.json.fileId).lean(), null);
  assert.ok(await StoredFile.findById(replacement.json.fileId).lean());
  check('replacing a staged avatar deletes the old file only after the draft saves');

  const rejectedReplace = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token,
    form: fileForm('avatar', png, 'image/png', 'c.png'),
  });
  const badPut = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { avatarFileId: rejectedReplace.json.fileId, password: 'nope' },
  });
  assert.equal(badPut.status, 400);
  const kept = await request(base, '/api/provider/onboarding/draft', { token });
  assert.equal(String(kept.json.draft.avatarFileId), replacement.json.fileId);
  assert.ok(await StoredFile.findById(replacement.json.fileId).lean());
  check('a rejected draft update keeps the previous avatar');

  const gifUpload = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token,
    form: fileForm('avatar', gif, 'image/gif', 'a.gif'),
  });
  assert.equal(gifUpload.status, 201, JSON.stringify(gifUpload.json));
  const gifDraft = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { avatarFileId: gifUpload.json.fileId },
  });
  assert.equal(gifDraft.status, 400);
  assert.equal(String(kept.json.draft.avatarFileId), replacement.json.fileId);
  check('a non jpg, png, or webp avatar is rejected');

  const big = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token,
    form: fileForm('avatar', Buffer.alloc(5 * 1024 * 1024 + 1), 'image/png', 'big.png'),
  });
  assert.equal(big.status, 400);
  check('an oversized avatar is rejected');

  const stranger = await User.create({
    name: 'Other Person',
    email: 'other.onboard@example.com',
    passwordHash: await hashPassword(PASSWORD),
    role: 'provider',
    isVerified: true,
  });
  const strangerFile = await StoredFile.create({
    ownerId: stranger._id,
    kind: 'avatar',
    originalName: 'other.png',
    mimeType: 'image/png',
    size: png.length,
  });
  const stolen = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { avatarFileId: String(strangerFile._id) },
  });
  assert.equal(stolen.status, 400);
  assert.ok(await StoredFile.findById(strangerFile._id).lean());
  check('a provider cannot reference another user file');

  const resume = await request(base, '/api/provider/onboarding/resume', {
    method: 'POST',
    token,
    form: fileForm('resume', pdf, 'application/pdf', 'priya.pdf'),
  });
  assert.equal(resume.status, 201, JSON.stringify(resume.json));
  const resumeDoc = await StoredFile.findById(resume.json.resume.resumeFileId).lean();
  assert.equal(String(resumeDoc.ownerId), String(providerUser._id));
  assert.equal(resumeDoc.kind, 'resume');
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 0);
  check('resume upload works before a provider profile exists');

  const badResume = await request(base, '/api/provider/onboarding/resume', {
    method: 'POST',
    token,
    form: fileForm('resume', Buffer.from('hello'), 'text/plain', 'notes.txt'),
  });
  assert.equal(badResume.status, 400);
  check('a non-PDF resume is rejected');

  await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { categories: ['Hire Tech Talent'], subCategories: ['Full Stack'] },
  });
  const leaveTalent = await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token,
    body: { categories: ['Mobile App Development'], subCategories: ['Flutter'] },
  });
  assert.equal(leaveTalent.status, 200, JSON.stringify(leaveTalent.json));
  assert.equal(leaveTalent.json.draft.resumeFileId ?? null, null);
  assert.equal(await StoredFile.findById(resume.json.resume.resumeFileId).lean(), null);
  check('leaving Hire Tech Talent clears the staged resume');

  const incomplete = await request(base, '/api/provider/onboarding/complete', { method: 'POST', token, body: {} });
  assert.equal(incomplete.status, 400);
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 0);
  assert.ok((await User.findById(providerUser._id).lean()).providerOnboardingDraft);
  check('an incomplete draft cannot create a profile and keeps the draft');

  const serviceDraft = {
    section: 'pricing',
    name: 'Priya Nair',
    phone: '9876543291',
    phoneCountry: 'IN',
    location: 'Pune',
    categories: ['Mobile App Development'],
    subCategories: ['Flutter'],
    title: 'Unique App Builder',
    bio: 'Flutter apps for early-stage product teams.',
    skills: ['Figma'],
    yearsOfExperience: 4,
    portfolioUrl: 'https://example.com/portfolio',
    githubUrl: 'https://github.com/priya',
    certifications: [{ name: 'Flutter Development', issuer: 'Google', year: '2022' }],
    education: [{ degree: 'B.Tech', institution: 'Pune University', year: '2020' }],
    hourlyEnabled: false,
    projectEnabled: true,
    avatarFileId: replacement.json.fileId,
  };
  await request(base, '/api/provider/onboarding/draft', { method: 'PUT', token, body: serviceDraft });
  const beforeSearch = await request(base, '/api/search?search=Unique%20App%20Builder');
  assert.equal(JSON.stringify(beforeSearch.json).includes('Unique App Builder'), false);

  const done = await request(base, '/api/provider/onboarding/complete', { method: 'POST', token, body: {} });
  assert.equal(done.status, 200, JSON.stringify(done.json));
  assert.equal(done.json.created, true);
  assert.equal(done.json.profile.startingPrice, 9999);
  assert.equal(done.json.profile.categories[0], 'Mobile App Development');
  assert.equal(done.json.user.providerApprovalStatus, undefined);
  assert.equal(Object.hasOwn(done.json.user, 'providerApprovalStatus'), false);
  const createdProfile = await ProviderProfile.findOne({ userId: providerUser._id }).lean();
  assert.equal(createdProfile.startingPrice, 9999);
  assert.match(done.json.user.avatar, new RegExp(replacement.json.fileId));
  const finishedUser = await User.findById(providerUser._id).lean();
  assert.equal(finishedUser.phone, '+919876543291');
  assert.equal(finishedUser.providerOnboardingDraft, undefined);
  assert.equal(Object.hasOwn(finishedUser, 'providerApprovalStatus'), false);
  const found = await request(base, '/api/search?search=Unique%20App%20Builder');
  assert.equal(found.status, 200);
  assert.equal(JSON.stringify(found.json).includes('Unique App Builder'), true);
  check('a complete service profile is created once, priced from the category, and searchable');

  const repeat = await request(base, '/api/provider/onboarding/complete', { method: 'POST', token, body: {} });
  assert.equal(repeat.status, 200, JSON.stringify(repeat.json));
  assert.equal(repeat.json.created, false);
  assert.equal(repeat.json.profile.id, done.json.profile.id);
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 1);
  check('repeating completion returns the existing profile');

  await User.updateOne(
    { _id: providerUser._id },
    { $set: { providerOnboardingDraft: { section: 'pricing', name: 'Priya Nair' } } },
  );
  const recovered = await request(base, '/api/provider/onboarding/complete', { method: 'POST', token, body: {} });
  assert.equal(recovered.status, 200);
  assert.equal(await ProviderProfile.countDocuments({ userId: providerUser._id }), 1);
  assert.equal((await User.findById(providerUser._id).lean()).providerOnboardingDraft, undefined);
  check('a stale draft is removed when completion finds the existing profile');

  const phoneOwner = await signup({
    name: 'Phone Owner',
    email: 'phone.owner@example.com',
    phone: '9876543288',
    phoneCountry: 'IN',
    password: PASSWORD,
    role: 'customer',
  });
  assert.equal(phoneOwner.status, 201);
  const talentSignup = await signup({
    name: 'Talent Person',
    email: 'talent.onboard@example.com',
    password: PASSWORD,
    role: 'provider',
  });
  const talentVerified = await verify('talent.onboard@example.com');
  const talentToken = talentVerified.json.token;
  const talentAvatar = await request(base, '/api/users/me/avatar', {
    method: 'POST',
    token: talentToken,
    form: fileForm('avatar', png, 'image/png', 'talent.png'),
  });
  const talentResume = await request(base, '/api/provider/onboarding/resume', {
    method: 'POST',
    token: talentToken,
    form: fileForm('resume', pdf, 'application/pdf', 'talent.pdf'),
  });
  const talentDraft = {
    section: 'pricing',
    name: 'Talent Person',
    phone: '9876543288',
    phoneCountry: 'IN',
    location: 'Delhi',
    categories: ['Hire Tech Talent'],
    subCategories: ['Full Stack'],
    title: 'Full Stack Engineer',
    bio: 'Builds product backends.',
    skills: ['Node.js'],
    yearsOfExperience: 6,
    portfolioUrl: 'https://example.com/talent',
    githubUrl: 'https://github.com/talent',
    certifications: [{ name: 'AWS', issuer: 'Amazon', year: '2021' }],
    education: [{ degree: 'B.Tech', institution: 'Delhi University', year: '2018' }],
    experience: [{ role: 'Engineer', company: 'Acme', period: '2021 - Present', description: 'Built things.' }],
    employmentPreference: 'Full-time',
    availabilityStatus: 'Available Immediately',
    expectedSalary: 1200000,
    hourlyEnabled: false,
    projectEnabled: false,
    avatarFileId: talentAvatar.json.fileId,
    resumeFileId: talentResume.json.resume.resumeFileId,
  };
  await request(base, '/api/provider/onboarding/draft', { method: 'PUT', token: talentToken, body: talentDraft });
  const duplicatePhone = await request(base, '/api/provider/onboarding/complete', {
    method: 'POST',
    token: talentToken,
    body: {},
  });
  assert.equal(duplicatePhone.status, 409);
  const talentUser = await User.findOne({ email: 'talent.onboard@example.com' });
  assert.equal(await ProviderProfile.countDocuments({ userId: talentUser._id }), 0);
  assert.ok(talentUser.providerOnboardingDraft);
  assert.ok(await StoredFile.findById(talentResume.json.resume.resumeFileId).lean());
  check('a duplicate phone is rejected and the draft and files stay');

  talentDraft.phone = '9876543277';
  await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token: talentToken,
    body: { ...talentDraft, resumeFileId: null },
  });
  const missingResume = await request(base, '/api/provider/onboarding/complete', {
    method: 'POST',
    token: talentToken,
    body: {},
  });
  assert.equal(missingResume.status, 400);
  assert.equal(await ProviderProfile.countDocuments({ userId: talentUser._id }), 0);
  check('Hire Tech Talent cannot finish without a resume');

  const talentResumeAgain = await request(base, '/api/provider/onboarding/resume', {
    method: 'POST',
    token: talentToken,
    form: fileForm('resume', pdf, 'application/pdf', 'talent.pdf'),
  });
  await request(base, '/api/provider/onboarding/draft', {
    method: 'PUT',
    token: talentToken,
    body: { ...talentDraft, resumeFileId: talentResumeAgain.json.resume.resumeFileId },
  });
  const [first, second] = await Promise.all([
    request(base, '/api/provider/onboarding/complete', { method: 'POST', token: talentToken, body: {} }),
    request(base, '/api/provider/onboarding/complete', { method: 'POST', token: talentToken, body: {} }),
  ]);
  assert.equal(first.status, 200, JSON.stringify(first.json));
  assert.equal(second.status, 200, JSON.stringify(second.json));
  assert.equal(await ProviderProfile.countDocuments({ userId: talentUser._id }), 1);
  const talentProfile = await ProviderProfile.findOne({ userId: talentUser._id }).lean();
  assert.equal(talentProfile.startingPrice, 4999);
  assert.equal(talentProfile.projectPricingEnabled, false);
  assert.equal(talentProfile.hourlyPricing.enabled, false);
  assert.equal(String(talentProfile.resume.fileId), talentResumeAgain.json.resume.resumeFileId);
  assert.equal((await User.findById(talentUser._id).lean()).providerApprovalStatus, undefined);
  check('concurrent talent completion creates one profile and keeps the resume');

  mint('new-provider', { email: 'new.provider@gmail.com', name: 'New Provider' });
  const googleNew = await request(base, '/api/auth/google/provider', {
    method: 'POST',
    body: { credential: 'new-provider' },
  });
  assert.equal(googleNew.status, 200, JSON.stringify(googleNew.json));
  assert.equal(googleNew.json.user.role, 'provider');
  assert.equal(googleNew.json.user.isVerified, true);
  assert.ok(googleNew.json.token);
  const googleUser = await User.findOne({ email: 'new.provider@gmail.com' }).lean();
  assert.equal(await ProviderProfile.countDocuments({ userId: googleUser._id }), 0);
  assert.equal(Object.hasOwn(googleUser, 'providerApprovalStatus'), false);
  check('authoritative Google signup creates a verified provider user only');

  mint('workspace', { email: 'person@outlook.com', hd: 'other.test' });
  const googleOtp = await request(base, '/api/auth/google/provider', {
    method: 'POST',
    body: { credential: 'workspace' },
  });
  assert.equal(googleOtp.status, 200, JSON.stringify(googleOtp.json));
  assert.equal(googleOtp.json.requiresVerification, true);
  assert.equal(googleOtp.json.token, undefined);
  assert.equal((await User.findOne({ email: 'person@outlook.com' }).lean()).isVerified, false);
  check('non-authoritative Google provider signup still sends an OTP');

  const passwordProvider = await User.create({
    name: 'Password Provider',
    email: 'password.provider@gmail.com',
    passwordHash: await hashPassword(PASSWORD),
    role: 'provider',
    isVerified: true,
  });
  mint('password-provider', { email: 'password.provider@gmail.com', sub: 'sub-password-provider' });
  const noLink = await request(base, '/api/auth/google/provider', {
    method: 'POST',
    body: { credential: 'password-provider' },
  });
  assert.equal(noLink.status, 409);
  assert.match(noLink.json.message, /email and password/i);
  const passwordRow = await User.findById(passwordProvider._id).lean();
  assert.equal(passwordRow.googleId, undefined);
  assert.equal(await User.countDocuments({ email: 'password.provider@gmail.com' }), 1);
  check('an existing provider password account is not duplicated or linked');

  mint('linked-provider', { email: 'linked.provider@gmail.com', sub: 'sub-linked-provider' });
  await request(base, '/api/auth/google/provider', { method: 'POST', body: { credential: 'linked-provider' } });
  const linkedAgain = await request(base, '/api/auth/google/provider', {
    method: 'POST',
    body: { credential: 'linked-provider' },
  });
  assert.equal(linkedAgain.status, 200, JSON.stringify(linkedAgain.json));
  assert.ok(linkedAgain.json.token);
  assert.equal(await User.countDocuments({ email: 'linked.provider@gmail.com' }), 1);
  check('an existing Google provider signs in to the same account');

  mint('customer-clash', { email: 'customer.onboard@example.com' });
  const clash = await request(base, '/api/auth/google/provider', {
    method: 'POST',
    body: { credential: 'customer-clash' },
  });
  assert.equal(clash.status, 409);
  assert.equal((await User.findOne({ email: 'customer.onboard@example.com' }).lean()).role, 'customer');
  check('an existing customer is not converted into a provider');

  mint('customer-google', { email: 'fresh.customer@gmail.com', name: 'Fresh Customer' });
  const customerGoogle = await request(base, '/api/auth/google', {
    method: 'POST',
    body: { credential: 'customer-google' },
  });
  assert.equal(customerGoogle.status, 200, JSON.stringify(customerGoogle.json));
  assert.equal(customerGoogle.json.user.role, 'customer');
  assert.ok(customerGoogle.json.token);
  check('customer Google sign-in is unchanged');

  const legacy = await User.create({
    name: 'Legacy Provider',
    email: 'legacy.onboard@example.com',
    passwordHash: await hashPassword(PASSWORD),
    role: 'provider',
    isVerified: true,
  });
  await ProviderProfile.create({
    userId: legacy._id,
    title: 'Legacy Website Expert',
    categories: ['Website Development'],
    startingPrice: 2999,
    skills: ['Figma'],
    bio: 'Already live.',
  });
  const legacyLogin = await request(base, '/api/auth/login', {
    method: 'POST',
    body: { email: 'legacy.onboard@example.com', password: PASSWORD },
  });
  assert.equal(legacyLogin.status, 200, JSON.stringify(legacyLogin.json));
  assert.ok(legacyLogin.json.token);
  const legacyMe = await request(base, '/api/users/me', { token: legacyLogin.json.token });
  assert.equal(legacyMe.status, 200);
  assert.equal(legacyMe.json.profile.title, 'Legacy Website Expert');
  const legacySearch = await request(base, '/api/search?search=Legacy%20Website%20Expert');
  assert.equal(JSON.stringify(legacySearch.json).includes('Legacy Website Expert'), true);
  const legacyEdit = await request(base, '/api/users/me', {
    method: 'PUT',
    token: legacyLogin.json.token,
    body: { bio: 'Still editable.' },
  });
  assert.equal(legacyEdit.status, 200, JSON.stringify(legacyEdit.json));
  assert.equal(legacyEdit.json.profile.bio, 'Still editable.');
  check('a legacy provider can sign in, stay searchable, and edit the existing profile');

  console.log(`${passed} passed`);
} finally {
  server.close();
  await disconnectDb();
  await memory.stop();
}
