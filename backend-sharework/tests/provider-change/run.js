import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5094';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTCHANGE00001';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretchange';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_provider_change';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001/';
process.env.DEV_OTP = '592841';
delete process.env.MVP_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment } = await import('../../src/services/email/liveTransport.js');
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const User = (await import('../../src/models/User.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const ProviderAddon = (await import('../../src/models/ProviderAddon.js')).default;
const ProviderProfileChangeRequest = (await import('../../src/models/ProviderProfileChangeRequest.js')).default;
const ProviderApprovalNotice = (await import('../../src/models/ProviderApprovalNotice.js')).default;
const StoredFile = (await import('../../src/models/StoredFile.js')).default;
const { hashPassword } = await import('../../src/utils/password.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { setProviderApprovalTransportForTests } = await import(
  '../../src/services/providerApprovalNotice.service.js'
);
const {
  recoverApplyingChangeRequests,
  setProviderChangeInterruptForTests,
  setProviderChangePersistHookForTests,
} = await import('../../src/services/providerChangeRequest.service.js');

const PASSWORD = 'Horse-battery-1';
const calls = [];
let failTransport = false;
let passed = 0;

const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

setProviderApprovalTransportForTests(async (payload, options) => {
  calls.push({ to: payload.to, subject: payload.subject, key: options.idempotencyKey });
  if (failTransport) return { error: { message: 'down' } };
  return { data: { id: 'test-message' } };
});

const request = async (base, path, { method = 'GET', token, body } = {}) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json().catch(() => ({}));
  return { status: response.status, json };
};

const gigBody = {
  title: 'Website build service',
  category: 'Website Development',
  description: `${'Website delivery scope for the provider change approval test. '.repeat(2)}Includes homepage and contact page.`,
  packages: [
    {
      name: 'Fixed price',
      description: 'Fixed price delivery for the website.',
      fixedPrice: 2999,
      deliveryDays: 7,
      revisions: 1,
      features: ['Homepage'],
    },
  ],
};

await connectDb();
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const passwordHash = await hashPassword(PASSWORD);

try {
  const admin = await User.create({
    name: 'Change Admin',
    email: 'change.admin@example.com',
    passwordHash,
    role: 'admin',
    isVerified: true,
  });
  const adminToken = signAccessToken(admin);
  const customer = await User.create({
    name: 'Change Customer',
    email: 'change.customer@example.com',
    passwordHash,
    role: 'customer',
    isVerified: true,
  });
  const customerToken = signAccessToken(customer);

  const signup = await request(base, '/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Meera Iyer',
      email: 'change.provider@example.com',
      phone: '+14155552671',
      phoneCountry: 'US',
      password: PASSWORD,
      role: 'provider',
      categories: ['Website Development'],
      skills: ['Figma'],
    },
  });
  assert.equal(signup.status, 201, JSON.stringify(signup.json));
  assert.equal(signup.json.user.providerApprovalStatus, 'pending');
  const providerId = signup.json.user.id;
  const verify = await request(base, '/api/auth/verify-otp', {
    method: 'POST',
    body: { email: 'change.provider@example.com', otp: process.env.DEV_OTP },
  });
  assert.equal(verify.status, 200, JSON.stringify(verify.json));
  const providerToken = verify.json.token;
  check('initial provider signup stays pending and can verify email');

  const incompleteSave = await request(base, '/api/users/me', {
    method: 'PUT',
    token: providerToken,
    body: { bio: 'This partial save must not be stored.' },
  });
  assert.equal(incompleteSave.status, 400, JSON.stringify(incompleteSave.json));
  assert.equal(
    incompleteSave.json.details.missingFields.some((item) => item.label === 'Certifications'),
    true,
  );
  check('an incomplete provider profile cannot be saved');

  const draft = await request(base, '/api/users/me', {
    method: 'PUT',
    token: providerToken,
    body: {
      title: 'Website Expert',
      location: 'Remote',
      bio: 'Draft bio visible after approval',
      subCategories: ['Frontend'],
      avatar: '/uploads/test-provider.jpg',
      certifications: [{ name: 'Meta Front-End Developer', issuer: 'Coursera', year: '2024' }],
      education: [{ degree: 'B.Tech Computer Science', institution: 'IIT Bombay', year: '2020' }],
    },
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.json));
  const recategorized = await request(base, '/api/users/me', {
    method: 'PUT',
    token: providerToken,
    body: { categories: ['UI/UX Design'] },
  });
  assert.equal(recategorized.status, 200, JSON.stringify(recategorized.json));
  assert.equal(recategorized.json.profile.startingPrice, 1999);
  const restored = await request(base, '/api/users/me', {
    method: 'PUT',
    token: providerToken,
    body: { categories: ['Website Development'] },
  });
  assert.equal(restored.status, 200, JSON.stringify(restored.json));
  assert.equal(restored.json.profile.startingPrice, 2999);
  check('a direct category change updates the provider starting price');
  const createdGig = await request(base, '/api/gigs', {
    method: 'POST',
    token: providerToken,
    body: gigBody,
  });
  assert.equal(createdGig.status, 201, JSON.stringify(createdGig.json));
  const gigId = createdGig.json.gig.id;
  const createdAddon = await request(base, '/api/provider/addons', {
    method: 'POST',
    token: providerToken,
    body: { category: 'Website Development', name: 'Extra page', price: 500 },
  });
  assert.equal(createdAddon.status, 201, JSON.stringify(createdAddon.json));
  const addonId = createdAddon.json.addon.id;
  check('pending provider can still edit profile, gigs, and add-ons directly');

  const approve = await request(base, `/api/admin/providers/${providerId}/approve`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(approve.status, 200, JSON.stringify(approve.json));
  assert.equal(approve.json.user.providerApprovalStatus, 'approved');
  const approvedDoc = await User.findById(providerId).lean();
  assert.equal(approvedDoc.providerApprovalStatus, 'approved');
  check('initial admin approval still marks the provider approved');

  const locked = await request(base, '/api/users/me', {
    method: 'PUT',
    token: providerToken,
    body: { bio: 'Bypass the lock' },
  });
  assert.equal(locked.status, 403, JSON.stringify(locked.json));
  assert.equal(locked.json.details.code, 'profile_locked');
  const lockedGig = await request(base, `/api/gigs/${gigId}`, {
    method: 'PUT',
    token: providerToken,
    body: { title: 'Direct edit should fail now' },
  });
  const lockedCreate = await request(base, '/api/gigs', { method: 'POST', token: providerToken, body: gigBody });
  const lockedDelete = await request(base, `/api/gigs/${gigId}`, { method: 'DELETE', token: providerToken });
  const lockedAvailability = await request(base, '/api/provider/availability', {
    method: 'POST',
    token: providerToken,
    body: {
      weeklySchedule: [{ day: 'Mon', enabled: true, start: '09:00', end: '18:00' }],
      vacationMode: { enabled: false },
    },
  });
  const lockedOnline = await request(base, '/api/provider/availability/toggle-online', {
    method: 'PUT',
    token: providerToken,
    body: { onlineStatus: 'online' },
  });
  const lockedAddon = await request(base, '/api/provider/addons', {
    method: 'POST',
    token: providerToken,
    body: { category: 'Website Development', name: 'Rush delivery', price: 100 },
  });
  const lockedAddonUpdate = await request(base, `/api/provider/addons/${addonId}`, {
    method: 'PUT',
    token: providerToken,
    body: { name: 'Renamed directly' },
  });
  const lockedArchive = await request(base, `/api/provider/addons/${addonId}`, {
    method: 'DELETE',
    token: providerToken,
  });
  for (const result of [lockedGig, lockedCreate, lockedDelete, lockedAvailability, lockedOnline, lockedAddon, lockedAddonUpdate, lockedArchive]) {
    assert.equal(result.status, 403, JSON.stringify(result.json));
  }
  const portfolio = await StoredFile.create({
    ownerId: providerId,
    kind: 'portfolio',
    originalName: 'shot.png',
    mimeType: 'image/png',
    size: 12,
  });
  const lockedFile = await request(base, `/api/files/${portfolio._id}`, { method: 'DELETE', token: providerToken });
  assert.equal(lockedFile.status, 403, JSON.stringify(lockedFile.json));
  const stillThere = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(stillThere.bio, 'Draft bio visible after approval');
  check('approved provider cannot write live profile, gig, availability, add-on, or portfolio data');

  const other = await User.create({
    name: 'Other Provider',
    email: 'change.other@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    providerApprovalStatus: 'approved',
    providerReviewGeneration: 1,
  });
  await ProviderProfile.create({
    userId: other._id,
    title: 'Other',
    categories: ['Website Development'],
    skills: ['Node'],
    startingPrice: 2999,
  });
  const otherToken = signAccessToken(other);
  const foreign = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: otherToken,
    body: { gigs: [{ op: 'update', gigId, gig: { title: 'Stolen gig title' } }] },
  });
  assert.equal(foreign.status, 404, JSON.stringify(foreign.json));
  const stranger = await request(base, `/api/gigs/${gigId}`, {
    method: 'PUT',
    token: otherToken,
    body: { title: 'Stolen gig title xx' },
  });
  assert.equal(stranger.status, 403, JSON.stringify(stranger.json));
  const anon = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    body: { profile: { bio: 'Nope' } },
  });
  assert.equal(anon.status, 401);
  check('providers cannot edit another provider and anonymous writes are rejected');

  const legacy = await User.create({
    name: 'Legacy Provider',
    email: 'change.legacy@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    avatar: '/uploads/legacy.jpg',
  });
  await ProviderProfile.create({
    userId: legacy._id,
    title: 'Legacy',
    location: 'Remote',
    categories: ['Website Development'],
    subCategories: ['Frontend'],
    skills: ['SEO'],
    startingPrice: 2999,
    bio: 'Legacy bio',
  });
  const legacyToken = signAccessToken(legacy);
  const legacyEdit = await request(base, '/api/users/me', {
    method: 'PUT',
    token: legacyToken,
    body: { bio: 'Legacy bio updated' },
  });
  assert.equal(legacyEdit.status, 200, JSON.stringify(legacyEdit.json));
  const legacyDoc = await User.findById(legacy._id).lean();
  assert.equal(Object.hasOwn(legacyDoc, 'providerApprovalStatus'), false);
  const customerEdit = await request(base, '/api/users/me', {
    method: 'PUT',
    token: customerToken,
    body: { name: 'Change Customer' },
  });
  assert.equal(customerEdit.status, 200, JSON.stringify(customerEdit.json));
  check('legacy providers and customers keep direct profile edits');

  const submitted = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: {
      profile: { bio: 'Proposed bio' },
      gigs: [{ op: 'update', gigId, gig: { title: 'Proposed gig title' } }],
      addons: [{ op: 'update', addonId, addon: { name: 'Proposed add-on' } }],
      availability: { onlineStatus: 'online' },
    },
  });
  assert.equal(submitted.status, 201, JSON.stringify(submitted.json));
  const requestId = submitted.json.request.id;
  assert.equal(submitted.json.request.status, 'pending');
  const duplicate = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Second proposal' } },
  });
  assert.equal(duplicate.status, 409, JSON.stringify(duplicate.json));
  const liveAfterSubmit = await ProviderProfile.findOne({ userId: providerId }).lean();
  const liveGig = await Gig.findById(gigId).lean();
  const liveAddon = await ProviderAddon.findById(addonId).lean();
  assert.equal(liveAfterSubmit.bio, 'Draft bio visible after approval');
  assert.equal(liveGig.title, 'Website build service');
  assert.equal(liveAddon.name, 'Extra page');
  assert.notEqual(liveAfterSubmit.availability?.onlineStatus, 'online');
  const publicProfile = await request(base, `/api/users/${providerId}/profile`, { token: customerToken });
  assert.equal(publicProfile.status, 200, JSON.stringify(publicProfile.json));
  assert.equal(publicProfile.json.profile.bio, 'Draft bio visible after approval');
  assert.equal(JSON.stringify(publicProfile.json).includes('Proposed bio'), false);
  const search = await request(base, '/api/search?search=Draft%20bio%20visible');
  assert.equal(search.status, 200, JSON.stringify(search.json));
  assert.equal(search.json.providers.some((item) => item.id === providerId || item.userId === providerId), true);
  const hiddenProposal = await request(base, '/api/search?search=Proposed%20bio');
  assert.equal(hiddenProposal.json.providers.some((item) => String(item.bio || '').includes('Proposed')), false);
  const stillApproved = await User.findById(providerId).lean();
  assert.equal(stillApproved.providerApprovalStatus, 'approved');
  check('a pending change keeps the approved profile public and does not hide the provider');

  const adminView = await request(base, `/api/admin/provider-change-requests/${requestId}`, { token: adminToken });
  assert.equal(adminView.status, 200, JSON.stringify(adminView.json));
  assert.equal(adminView.json.current.bio, 'Draft bio visible after approval');
  assert.equal(adminView.json.request.proposed.profile.bio, 'Proposed bio');
  const providerForbidden = await request(base, `/api/admin/provider-change-requests/${requestId}/approve`, {
    method: 'POST',
    token: providerToken,
    body: { generation: 1 },
  });
  assert.equal(providerForbidden.status, 403);
  check('admin can compare current and proposed values');

  const staleBefore = await request(base, `/api/admin/provider-change-requests/${requestId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 9 },
  });
  assert.equal(staleBefore.status, 409, JSON.stringify(staleBefore.json));
  const corrections = await request(base, `/api/admin/provider-change-requests/${requestId}/corrections`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'Shorten the bio' },
  });
  assert.equal(corrections.status, 200, JSON.stringify(corrections.json));
  assert.equal(corrections.json.request.status, 'changes_requested');
  const unchanged = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(unchanged.bio, 'Draft bio visible after approval');
  const resubmitted = await request(base, '/api/provider/change-requests/current', {
    method: 'PUT',
    token: providerToken,
    body: { generation: 1, profile: { bio: 'Corrected bio', categories: ['Mobile App Development'] } },
  });
  assert.equal(resubmitted.status, 200, JSON.stringify(resubmitted.json));
  assert.equal(resubmitted.json.request.generation, 2);
  assert.equal(resubmitted.json.request.status, 'pending');
  const staleGeneration = await request(base, `/api/admin/provider-change-requests/${requestId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(staleGeneration.status, 409, JSON.stringify(staleGeneration.json));
  const bioStillDraft = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(bioStillDraft.bio, 'Draft bio visible after approval');
  check('corrections preserve live data and a stale generation cannot apply');

  const applied = await request(base, `/api/admin/provider-change-requests/${requestId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 2 },
  });
  assert.equal(applied.status, 200, JSON.stringify(applied.json));
  assert.equal(applied.json.changed, true);
  const after = await ProviderProfile.findOne({ userId: providerId }).lean();
  const afterUser = await User.findById(providerId).lean();
  assert.equal(after.bio, 'Corrected bio');
  assert.deepEqual(after.categories, ['Mobile App Development']);
  assert.equal(after.startingPrice, 9999);
  assert.equal(afterUser.providerApprovalStatus, 'approved');
  assert.equal(afterUser.providerProfileRevision, 1);
  const publicAfter = await request(base, `/api/users/${providerId}/profile`, { token: customerToken });
  assert.equal(publicAfter.json.profile.bio, 'Corrected bio');
  const repeat = await request(base, `/api/admin/provider-change-requests/${requestId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 2 },
  });
  assert.equal(repeat.status, 200, JSON.stringify(repeat.json));
  assert.equal(repeat.json.changed, false);
  const afterRepeat = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(afterRepeat.bio, 'Corrected bio');
  assert.equal(afterUser.providerProfileRevision, (await User.findById(providerId).lean()).providerProfileRevision);
  check('approval applies the corrected version once and leaves the provider approved');

  const rejectedSubmit = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Rejected bio' } },
  });
  assert.equal(rejectedSubmit.status, 201, JSON.stringify(rejectedSubmit.json));
  const rejectedId = rejectedSubmit.json.request.id;
  const rejected = await request(base, `/api/admin/provider-change-requests/${rejectedId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'Not a fit' },
  });
  assert.equal(rejected.status, 200, JSON.stringify(rejected.json));
  const afterReject = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(afterReject.bio, 'Corrected bio');
  check('rejection leaves the approved profile unchanged');

  const raceSubmit = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Race bio' } },
  });
  assert.equal(raceSubmit.status, 201, JSON.stringify(raceSubmit.json));
  const raceId = raceSubmit.json.request.id;
  const raced = await Promise.all([
    request(base, `/api/admin/provider-change-requests/${raceId}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { generation: 1 },
    }),
    request(base, `/api/admin/provider-change-requests/${raceId}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { generation: 1 },
    }),
  ]);
  const appliedRaces = raced.filter((item) => item.status === 200 && item.json.changed === true);
  assert.equal(appliedRaces.length, 1, JSON.stringify(raced.map((item) => ({ status: item.status, changed: item.json.changed, message: item.json.message }))));
  const raceProfile = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(raceProfile.bio, 'Race bio');
  const revisionAfterRace = (await User.findById(providerId).lean()).providerProfileRevision;
  assert.equal(revisionAfterRace, 2);
  check('concurrent approvals apply the change once');

  failTransport = true;
  const callsBefore = calls.length;
  const mailSubmit = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Mail failure bio' } },
  });
  assert.equal(mailSubmit.status, 201, JSON.stringify(mailSubmit.json));
  const mailId = mailSubmit.json.request.id;
  const mailDecision = await request(base, `/api/admin/provider-change-requests/${mailId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(mailDecision.status, 200, JSON.stringify(mailDecision.json));
  assert.equal(mailDecision.json.changed, true);
  const mailed = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(mailed.bio, 'Mail failure bio');
  const failedNotices = await ProviderApprovalNotice.find({ requestId: mailId, status: { $in: ['failed', 'unknown'] } });
  assert.ok(failedNotices.length > 0);
  const again = await request(base, `/api/admin/provider-change-requests/${mailId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(again.json.changed, false);
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, 'Mail failure bio');
  assert.ok(calls.length > callsBefore);
  check('email failure does not undo or repeat a committed decision');

  const gigProposal = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { gigs: [{ op: 'create', gig: { ...gigBody, title: 'Second approved service' } }] },
  });
  assert.equal(gigProposal.status, 201, JSON.stringify(gigProposal.json));
  const beforeCount = await Gig.countDocuments({ providerId });
  const gigApproved = await request(base, `/api/admin/provider-change-requests/${gigProposal.json.request.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(gigApproved.status, 200, JSON.stringify(gigApproved.json));
  assert.equal(await Gig.countDocuments({ providerId }), beforeCount + 1);
  const deleteProposal = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { gigs: [{ op: 'delete', gigId }] },
  });
  assert.equal(deleteProposal.status, 201, JSON.stringify(deleteProposal.json));
  assert.ok(await Gig.findById(gigId));
  const deleted = await request(base, `/api/admin/provider-change-requests/${deleteProposal.json.request.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.json));
  assert.equal(await Gig.findById(gigId), null);
  check('gig create and delete wait for approval');

  const subjects = calls.map((item) => item.subject);
  assert.ok(subjects.includes('ShareWork provider profile change'));
  assert.ok(subjects.includes('Your ShareWork profile changes are approved'));
  assert.ok(subjects.includes('Your ShareWork profile changes were not approved'));
  assert.ok(subjects.includes('ShareWork profile changes need corrections'));
  const history = await ProviderProfileChangeRequest.findById(requestId).lean();
  assert.ok(history.history.some((item) => item.action === 'changes_requested' && item.reason === 'Shorten the bio'));
  assert.ok(history.history.some((item) => item.action === 'approved' && item.generation === 2));
  check('change emails and decision history match the review');

  const liveBio = (await ProviderProfile.findOne({ userId: providerId }).lean()).bio;
  const keptDecision = await ProviderProfileChangeRequest.findOne({ providerId, status: 'rejected' }).select('_id').lean();
  setProviderChangePersistHookForTests(async () => {
    throw new Error('payload persistence failed');
  });
  const failedCreate = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Should not be stored' } },
  });
  assert.equal(failedCreate.status, 500, JSON.stringify(failedCreate.json));
  assert.equal(await ProviderProfileChangeRequest.countDocuments({ providerId, status: 'draft' }), 0);
  assert.equal(await ProviderProfileChangeRequest.countDocuments({ providerId, status: 'pending' }), 0);
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  assert.ok(await ProviderProfileChangeRequest.findById(keptDecision._id));
  setProviderChangePersistHookForTests(null);
  check('a failed payload write leaves no pending request and keeps older decisions');

  setProviderChangePersistHookForTests(async (draft) => {
    await ProviderProfileChangeRequest.updateOne(
      { _id: draft._id, status: 'draft' },
      { $set: { status: 'pending' } },
    );
    throw new Error('payload persistence failed');
  });
  const protectedCreate = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Kept after cleanup' } },
  });
  assert.equal(protectedCreate.status, 500, JSON.stringify(protectedCreate.json));
  const keptPending = await ProviderProfileChangeRequest.findOne({ providerId, status: 'pending' }).lean();
  assert.ok(keptPending);
  assert.equal(keptPending.profile.bio, 'Kept after cleanup');
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  setProviderChangePersistHookForTests(null);
  const closeKept = await request(base, `/api/admin/provider-change-requests/${keptPending._id}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'Close the cleanup fixture' },
  });
  assert.equal(closeKept.status, 200, JSON.stringify(closeKept.json));
  check('draft cleanup does not delete a request that already became pending');

  const racedCreate = await Promise.all([
    request(base, '/api/provider/change-requests', {
      method: 'POST',
      token: providerToken,
      body: { profile: { bio: 'First concurrent create' } },
    }),
    request(base, '/api/provider/change-requests', {
      method: 'POST',
      token: providerToken,
      body: { profile: { bio: 'Second concurrent create' } },
    }),
  ]);
  const created = racedCreate.filter((item) => item.status === 201);
  const conflicts = racedCreate.filter((item) => item.status === 409);
  assert.equal(created.length, 1, JSON.stringify(racedCreate.map((item) => item.status)));
  assert.equal(conflicts.length, 1, JSON.stringify(racedCreate.map((item) => ({ status: item.status, message: item.json.message }))));
  assert.equal(await ProviderProfileChangeRequest.countDocuments({ providerId, status: 'pending' }), 1);
  assert.equal(await ProviderProfileChangeRequest.countDocuments({ providerId, status: 'draft' }), 0);
  const createdId = created[0].json.request.id;
  const closeCreated = await request(base, `/api/admin/provider-change-requests/${createdId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'Close the create race' },
  });
  assert.equal(closeCreated.status, 200, JSON.stringify(closeCreated.json));
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  check('concurrent creates leave one pending request');

  const correctionSeed = await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: 'Needs correction' } },
  });
  assert.equal(correctionSeed.status, 201, JSON.stringify(correctionSeed.json));
  const correctionId = correctionSeed.json.request.id;
  const ask = await request(base, `/api/admin/provider-change-requests/${correctionId}/corrections`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'Try again' },
  });
  assert.equal(ask.status, 200, JSON.stringify(ask.json));
  const staleResubmit = await request(base, '/api/provider/change-requests/current', {
    method: 'PUT',
    token: providerToken,
    body: { generation: 9, profile: { bio: 'Wrong generation' } },
  });
  assert.equal(staleResubmit.status, 409, JSON.stringify(staleResubmit.json));
  const stillCorrections = await ProviderProfileChangeRequest.findById(correctionId).lean();
  assert.equal(stillCorrections.status, 'changes_requested');
  assert.equal(stillCorrections.generation, 1);
  const resubmitRace = await Promise.all([
    request(base, '/api/provider/change-requests/current', {
      method: 'PUT',
      token: providerToken,
      body: { generation: 1, profile: { bio: 'Resubmit A' } },
    }),
    request(base, '/api/provider/change-requests/current', {
      method: 'PUT',
      token: providerToken,
      body: { generation: 1, profile: { bio: 'Resubmit B' } },
    }),
  ]);
  const resubmitWins = resubmitRace.filter((item) => item.status === 200);
  const resubmitConflicts = resubmitRace.filter((item) => item.status === 409);
  assert.equal(resubmitWins.length, 1, JSON.stringify(resubmitRace.map((item) => ({ status: item.status, message: item.json.message }))));
  assert.equal(resubmitConflicts.length, 1);
  assert.equal(resubmitWins[0].json.request.id, correctionId);
  assert.equal(resubmitWins[0].json.request.generation, 2);
  const afterResubmit = await ProviderProfileChangeRequest.findById(correctionId).lean();
  assert.equal(afterResubmit.status, 'pending');
  assert.equal(afterResubmit.generation, 2);
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  const closeResubmit = await request(base, `/api/admin/provider-change-requests/${correctionId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 2, reason: 'Close the resubmit race' },
  });
  assert.equal(closeResubmit.status, 200, JSON.stringify(closeResubmit.json));
  check('one concurrent resubmit advances the same request a single generation');

  const interruptApprove = async (phase, body) => {
    setProviderChangeInterruptForTests(phase);
    const result = await request(base, `/api/admin/provider-change-requests/${body.id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { generation: body.generation },
    });
    setProviderChangeInterruptForTests(null);
    return result;
  };
  const openProposal = async (body) => {
    const opened = await request(base, '/api/provider/change-requests', {
      method: 'POST',
      token: providerToken,
      body,
    });
    assert.equal(opened.status, 201, JSON.stringify(opened.json));
    return opened.json.request;
  };

  const beforeSnap = await openProposal({ profile: { bio: 'Before snapshot' } });
  const beforeSnapResult = await interruptApprove('beforeSnapshotSave', beforeSnap);
  assert.equal(beforeSnapResult.status, 500, JSON.stringify(beforeSnapResult.json));
  let stored = await ProviderProfileChangeRequest.findById(beforeSnap.id).lean();
  assert.equal(stored.status, 'pending');
  assert.equal(stored.recoverySnapshot, null);
  await recoverApplyingChangeRequests();
  stored = await ProviderProfileChangeRequest.findById(beforeSnap.id).lean();
  assert.equal(stored.status, 'pending');
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  const beforeSnapApplied = await request(base, `/api/admin/provider-change-requests/${beforeSnap.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(beforeSnapApplied.status, 200, JSON.stringify(beforeSnapApplied.json));
  assert.equal(beforeSnapApplied.json.changed, true);
  const beforeSnapRepeat = await request(base, `/api/admin/provider-change-requests/${beforeSnap.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(beforeSnapRepeat.json.changed, false);
  check('an interrupt before the snapshot leaves the request pending and applies once');

  await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: liveBio } },
  }).then(async (reset) => {
    assert.equal(reset.status, 201, JSON.stringify(reset.json));
    const approvedReset = await request(base, `/api/admin/provider-change-requests/${reset.json.request.id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { generation: 1 },
    });
    assert.equal(approvedReset.status, 200, JSON.stringify(approvedReset.json));
  });

  const afterSnap = await openProposal({ profile: { bio: 'After snapshot' } });
  const afterSnapResult = await interruptApprove('afterSnapshotBeforeClaim', afterSnap);
  assert.equal(afterSnapResult.status, 500, JSON.stringify(afterSnapResult.json));
  stored = await ProviderProfileChangeRequest.findById(afterSnap.id).lean();
  assert.equal(stored.status, 'pending');
  assert.ok(stored.recoverySnapshot?.profile);
  await recoverApplyingChangeRequests();
  stored = await ProviderProfileChangeRequest.findById(afterSnap.id).lean();
  assert.equal(stored.status, 'pending');
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, liveBio);
  const afterSnapApplied = await request(base, `/api/admin/provider-change-requests/${afterSnap.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(afterSnapApplied.json.changed, true);
  check('an interrupt after the snapshot and before the claim stays reviewable');

  await request(base, '/api/provider/change-requests', {
    method: 'POST',
    token: providerToken,
    body: { profile: { bio: liveBio } },
  }).then(async (reset) => {
    const approvedReset = await request(base, `/api/admin/provider-change-requests/${reset.json.request.id}/approve`, {
      method: 'POST',
      token: adminToken,
      body: { generation: 1 },
    });
    assert.equal(approvedReset.status, 200, JSON.stringify(approvedReset.json));
  });

  const claimed = await openProposal({ profile: { bio: 'Claimed only' } });
  const claimedResult = await interruptApprove('afterClaimBeforeWrite', claimed);
  assert.equal(claimedResult.status, 500, JSON.stringify(claimedResult.json));
  stored = await ProviderProfileChangeRequest.findById(claimed.id).lean();
  assert.equal(stored.status, 'applying');
  assert.equal(stored.applyPhase, 'claimed');
  assert.equal(stored.appliedAt ?? null, null);
  await ProviderProfile.updateOne({ userId: providerId }, { $inc: { totalEarnings: 80, completedProjects: 1 } });
  await recoverApplyingChangeRequests();
  stored = await ProviderProfileChangeRequest.findById(claimed.id).lean();
  const afterClaimRecovery = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(stored.status, 'pending');
  assert.equal(stored.recoverySnapshot, null);
  assert.equal(afterClaimRecovery.bio, liveBio);
  assert.equal(afterClaimRecovery.totalEarnings, 80);
  assert.equal(afterClaimRecovery.completedProjects, 1);
  const claimedApplied = await request(base, `/api/admin/provider-change-requests/${claimed.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(claimedApplied.json.changed, true);
  const claimedRepeat = await request(base, `/api/admin/provider-change-requests/${claimed.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(claimedRepeat.json.changed, false);
  const afterClaimApply = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(afterClaimApply.bio, 'Claimed only');
  assert.equal(afterClaimApply.totalEarnings, 80);
  check('recovery before live writes keeps system counters and applies once');

  const gigCountBefore = await Gig.countDocuments({ providerId });
  const partial = await openProposal({
    profile: { bio: 'Partial apply' },
    gigs: [{ op: 'create', gig: gigBody }],
  });
  const partialResult = await interruptApprove('duringApply', partial);
  assert.equal(partialResult.status, 500, JSON.stringify(partialResult.json));
  stored = await ProviderProfileChangeRequest.findById(partial.id).lean();
  assert.equal(stored.status, 'applying');
  assert.equal(stored.applyPhase, 'writing');
  assert.equal(await Gig.countDocuments({ providerId }), gigCountBefore + 1);
  await ProviderProfile.updateOne({ userId: providerId }, { $inc: { totalEarnings: 20 } });
  await recoverApplyingChangeRequests();
  stored = await ProviderProfileChangeRequest.findById(partial.id).lean();
  const afterPartialRecovery = await ProviderProfile.findOne({ userId: providerId }).lean();
  assert.equal(stored.status, 'pending');
  assert.equal(afterPartialRecovery.bio, 'Claimed only');
  assert.equal(afterPartialRecovery.totalEarnings, 100);
  assert.equal(await Gig.countDocuments({ providerId }), gigCountBefore);
  const partialApplied = await request(base, `/api/admin/provider-change-requests/${partial.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(partialApplied.json.changed, true);
  assert.equal(await Gig.countDocuments({ providerId }), gigCountBefore + 1);
  const partialRepeat = await request(base, `/api/admin/provider-change-requests/${partial.id}/approve`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1 },
  });
  assert.equal(partialRepeat.json.changed, false);
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).totalEarnings, 100);
  check('recovery undoes a partial multi-resource apply and does not apply it twice');

  const bare = await ProviderProfileChangeRequest.create({
    providerId,
    generation: 1,
    baseRevision: (await User.findById(providerId).lean()).providerProfileRevision || 0,
    status: 'applying',
    submittedAt: new Date(),
    profile: { bio: 'Must not go live' },
  });
  await recoverApplyingChangeRequests();
  const bareAfter = await ProviderProfileChangeRequest.findById(bare._id).lean();
  assert.equal(bareAfter.status, 'pending');
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, 'Partial apply');
  const bareReject = await request(base, `/api/admin/provider-change-requests/${bare._id}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { generation: 1, reason: 'No snapshot was stored' },
  });
  assert.equal(bareReject.status, 200, JSON.stringify(bareReject.json));
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, 'Partial apply');
  check('an applying request with no snapshot and no live write returns to pending');

  const unsafe = await ProviderProfileChangeRequest.create({
    providerId,
    generation: 1,
    baseRevision: 0,
    status: 'applying',
    applyPhase: 'writing',
    submittedAt: new Date(),
    profile: { bio: 'Do not restore blindly' },
  });
  await recoverApplyingChangeRequests();
  const unsafeAfter = await ProviderProfileChangeRequest.findById(unsafe._id).lean();
  assert.equal(unsafeAfter.status, 'applying');
  assert.equal((await ProviderProfile.findOne({ userId: providerId }).lean()).bio, 'Partial apply');
  await ProviderProfileChangeRequest.updateOne({ _id: unsafe._id }, { $set: { status: 'rejected', reviewReason: 'fixture' } });
  check('recovery leaves an applying write with no snapshot untouched');

  console.log(`provider change tests passed (${passed})`);
} finally {
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
