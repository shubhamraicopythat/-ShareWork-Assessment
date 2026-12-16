import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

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
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTAPPROVAL001';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretapproval';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_provider_approval';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://127.0.0.1:3001/';
process.env.DEV_OTP = '592841';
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
const Gig = (await import('../../src/models/Gig.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const Notification = (await import('../../src/models/Notification.js')).default;
const ProviderApprovalNotice = (await import('../../src/models/ProviderApprovalNotice.js')).default;
const { hashPassword } = await import('../../src/utils/password.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { setProviderApprovalTransportForTests } = await import(
  '../../src/services/providerApprovalNotice.service.js'
);
const { ensureProviderReviewNotices, recoverProviderApprovalNotices } = await import(
  '../../src/services/providerApprovalNotice.service.js'
);
const { primeLandingCacheForTests } = await import('../../src/services/landing.service.js');
const { settleConnectionRequestJobs } = await import(
  '../../src/services/connectionRequestEmail.service.js'
);

const PASSWORD = 'Horse-battery-1';
const calls = [];
let failTransport = false;
let passed = 0;

const check = (name) => {
  passed += 1;
  console.log(`ok ${name}`);
};

setProviderApprovalTransportForTests(async (payload, options) => {
  calls.push({
    to: payload.to,
    subject: payload.subject,
    html: payload.html,
    text: payload.text,
    key: options.idempotencyKey,
  });
  if (failTransport) {
    return { error: { message: 'down' } };
  }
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
  return { status: response.status, json, headers: response.headers };
};

const authHeader = (token) => ({ token });

await connectDb();
const app = createApp();
const server = http.createServer(app);
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const base = `http://127.0.0.1:${address.port}`;

const passwordHash = await hashPassword(PASSWORD);

const gigFor = (providerId, title) =>
  Gig.create({
    providerId,
    title,
    category: 'Website Development',
    description: 'A website gig used only to check public visibility rules.',
    packages: [
      {
        name: 'Fixed price',
        description: 'Fixed price delivery.',
        fixedPrice: 2999,
        deliveryDays: 7,
        revisions: 1,
        features: ['Homepage'],
      },
    ],
    isActive: true,
  });

const profileFor = (userId, title) =>
  ProviderProfile.create({
    userId,
    title,
    categories: ['Website Development'],
    skills: ['Figma'],
    startingPrice: 2999,
    bio: `${title} bio`,
  });

try {
  const admin = await User.create({
    name: 'Review Admin',
    email: 'review.admin@example.com',
    passwordHash,
    role: 'admin',
    isVerified: true,
  });
  const unverifiedAdmin = await User.create({
    name: 'Unverified Admin',
    email: 'unverified.admin@example.com',
    passwordHash,
    role: 'admin',
    isVerified: false,
  });
  const bannedAdmin = await User.create({
    name: 'Banned Admin',
    email: 'banned.admin@example.com',
    passwordHash,
    role: 'admin',
    isVerified: true,
    isBanned: true,
  });
  const adminToken = signAccessToken(admin);

  const customerSignup = await request(base, '/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Aarav Sharma',
      email: 'approval.customer@example.com',
      phone: '9876543210',
      phoneCountry: 'IN',
      password: PASSWORD,
      role: 'customer',
    },
  });
  assert.equal(customerSignup.status, 201);
  assert.equal(customerSignup.json.requiresVerification, true);
  assert.equal(customerSignup.json.message, 'OTP sent');
  assert.equal(Object.hasOwn(customerSignup.json.user, 'providerApprovalStatus'), false);
  const customerDoc = await User.findOne({ email: 'approval.customer@example.com' }).lean();
  assert.equal(Object.hasOwn(customerDoc, 'providerApprovalStatus'), false);
  assert.equal(customerDoc.isVerified, false);
  const customerVerify = await request(base, '/api/auth/verify-otp', {
    method: 'POST',
    body: { email: 'approval.customer@example.com', otp: process.env.DEV_OTP },
  });
  assert.equal(customerVerify.status, 200);
  assert.equal(customerVerify.json.verified, true);
  assert.equal(customerVerify.json.user.isVerified, true);
  assert.equal(Object.hasOwn(customerVerify.json.user, 'providerApprovalStatus'), false);
  const customerToken = customerVerify.json.token;
  check('customer signup keeps OTP behavior and omits provider approval');

  const providerSignup = await request(base, '/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Priya Nair',
      email: 'approval.provider@example.com',
      phone: '+14155552671',
      phoneCountry: 'IN',
      password: PASSWORD,
      role: 'provider',
      categories: ['Website Development'],
      skills: ['Figma'],
    },
  });
  assert.equal(providerSignup.status, 201);
  assert.equal(providerSignup.json.requiresVerification, true);
  assert.equal(providerSignup.json.user.providerApprovalStatus, 'pending');
  assert.equal(JSON.stringify(providerSignup.json).includes(process.env.DEV_OTP), false);
  assert.equal(JSON.stringify(providerSignup.json).includes(PASSWORD), false);
  const providerDoc = await User.findById(providerSignup.json.user.id).lean();
  assert.equal(providerDoc.providerApprovalStatus, 'pending');
  assert.equal(providerDoc.providerReviewGeneration, 1);
  assert.equal(providerDoc.isVerified, false);
  const providerVerify = await request(base, '/api/auth/verify-otp', {
    method: 'POST',
    body: { email: 'approval.provider@example.com', otp: process.env.DEV_OTP },
  });
  assert.equal(providerVerify.status, 200);
  assert.equal(providerVerify.json.user.isVerified, true);
  assert.equal(providerVerify.json.user.providerApprovalStatus, 'pending');
  const providerToken = providerVerify.json.token;
  const providerId = providerSignup.json.user.id;
  const verifiedDoc = await User.findById(providerId).lean();
  assert.equal(verifiedDoc.providerApprovalStatus, 'pending');
  check('provider signup is pending and OTP verification does not approve it');

  const adminNotes = await Notification.find({ userId: admin._id }).lean();
  const unverifiedNotes = await Notification.countDocuments({ userId: unverifiedAdmin._id });
  const bannedNotes = await Notification.countDocuments({ userId: bannedAdmin._id });
  assert.equal(adminNotes.length, 1);
  assert.equal(adminNotes[0].type, 'system');
  assert.equal(adminNotes[0].isRead, false);
  assert.equal(adminNotes[0].link, `/users?user=${providerId}`);
  assert.equal(unverifiedNotes, 0);
  assert.equal(bannedNotes, 0);
  const reviewMails = calls.filter((call) => call.key.includes(`${providerId}:review_requested:`));
  assert.equal(reviewMails.length, 1);
  assert.equal(reviewMails[0].subject.includes('awaiting approval'), true);
  assert.equal(reviewMails[0].html.includes(process.env.DEV_OTP), false);
  assert.equal(reviewMails[0].text.includes(PASSWORD), false);
  const beforeRepeat = calls.length;
  await ensureProviderReviewNotices(verifiedDoc);
  assert.equal(await Notification.countDocuments({ userId: admin._id }), 1);
  assert.equal(calls.length, beforeRepeat);
  check('one admin bell and one review email; retries do not duplicate them');

  const legacy = await User.create({
    name: 'Legacy Provider',
    email: 'legacy.provider@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
  });
  const banned = await User.create({
    name: 'Banned Provider',
    email: 'banned.provider@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    isBanned: true,
  });
  const held = await User.create({
    name: 'Held Provider',
    email: 'held.provider@example.com',
    passwordHash,
    role: 'provider',
    isVerified: true,
    moderationStatus: 'temporary_hold',
  });
  await profileFor(legacy._id, 'Legacy Provider');
  await profileFor(banned._id, 'Banned Provider');
  await profileFor(held._id, 'Held Provider');
  const legacyGig = await gigFor(legacy._id, 'Legacy website gig');
  const pendingGig = await gigFor(providerId, 'Pending website gig');
  await gigFor(banned._id, 'Banned website gig');

  const discover = await request(base, '/api/customers/discover', authHeader(customerToken));
  const discoverIds = discover.json.providers.map((item) => item.id);
  assert.equal(discover.status, 200);
  assert.equal(discoverIds.includes(String(legacy._id)), true);
  assert.equal(discoverIds.includes(providerId), false);
  assert.equal(discoverIds.includes(String(banned._id)), false);
  assert.equal(discoverIds.includes(String(held._id)), true);
  check('discover hides pending and banned providers and keeps legacy providers');

  const search = await request(base, '/api/search');
  const searchIds = search.json.providers.map((item) => item.id);
  const website = search.json.categories.find((item) => item.name === 'Website Development');
  assert.equal(searchIds.includes(String(legacy._id)), true);
  assert.equal(searchIds.includes(providerId), false);
  assert.equal(website.providers, 2);
  check('search and category counts omit the pending provider');

  const landing = await request(base, '/api/landing');
  const landingProviders = landing.json.popularServices.map((item) => item.providerId);
  const landingWebsite = landing.json.categories.find((item) => item.name === 'Website Development');
  assert.equal(landingProviders.includes(providerId), false);
  assert.equal(landingProviders.includes(String(legacy._id)), true);
  assert.equal(landingWebsite.gigs, 1);
  assert.equal(landingWebsite.providers >= 1, true);
  check('landing services and gig counts omit the pending provider');

  const publicCategories = await request(base, '/api/categories');
  const publicWebsite = publicCategories.json.categories.find((item) => item.name === 'Website Development');
  assert.equal(publicWebsite.gigs, 1);
  const adminCategories = await request(base, '/api/admin/categories', authHeader(adminToken));
  const adminWebsite = adminCategories.json.categories.find((item) => item.name === 'Website Development');
  assert.equal(adminWebsite.gigs, 3);
  check('public category gig counts stay limited to visible providers');

  const hiddenProfile = await request(base, `/api/users/${providerId}/profile`, authHeader(customerToken));
  const legacyProfile = await request(base, `/api/users/${legacy._id}/profile`, authHeader(customerToken));
  assert.equal(hiddenProfile.status, 404);
  assert.equal(legacyProfile.status, 200);
  assert.equal(legacyProfile.json.user.name, 'Legacy Provider');
  check('public profile hides a pending provider and shows a legacy provider');

  const hiddenGig = await request(base, `/api/gigs/${pendingGig._id}`);
  const legacyGigResponse = await request(base, `/api/gigs/${legacyGig._id}`);
  assert.equal(hiddenGig.status, 404);
  assert.equal(legacyGigResponse.status, 200);
  const hiddenList = await request(base, `/api/providers/${providerId}/gigs`, authHeader(customerToken));
  const ownList = await request(base, `/api/providers/${providerId}/gigs`, authHeader(providerToken));
  const legacyList = await request(base, `/api/providers/${legacy._id}/gigs`, authHeader(customerToken));
  assert.equal(hiddenList.status, 404);
  assert.equal(ownList.status, 200);
  assert.equal(ownList.json.gigs.length, 1);
  assert.equal(legacyList.status, 200);
  check('public gig reads hide pending providers while the owner can still list them');

  const pendingChat = await request(base, '/api/conversations', {
    method: 'POST',
    token: customerToken,
    body: { providerId },
  });
  const pendingConnect = await request(base, '/api/connection-requests', {
    method: 'POST',
    token: customerToken,
    body: { providerId },
  });
  const legacyChat = await request(base, '/api/conversations', {
    method: 'POST',
    token: customerToken,
    body: { providerId: String(legacy._id) },
  });
  const heldChat = await request(base, '/api/conversations', {
    method: 'POST',
    token: customerToken,
    body: { providerId: String(held._id) },
  });
  const bannedChat = await request(base, '/api/conversations', {
    method: 'POST',
    token: customerToken,
    body: { providerId: String(banned._id) },
  });
  assert.equal(pendingChat.status, 404);
  assert.equal(pendingConnect.status, 404);
  assert.equal(legacyChat.status, 201);
  assert.equal(heldChat.status, 404);
  assert.equal(bannedChat.status, 404);
  check('contact flows reject pending, held, and banned providers and allow a legacy provider');

  const dashboard = await request(base, '/api/provider/dashboard/stats', authHeader(providerToken));
  assert.equal(dashboard.status, 200);
  const createdGig = await request(base, '/api/gigs', {
    method: 'POST',
    token: providerToken,
    body: {
      title: 'Pending provider website',
      category: 'Website Development',
      description: 'This private gig is prepared before admin approval and must stay hidden from customers until an admin approves the provider.',
      packages: [
        {
          name: 'Fixed price',
          description: 'Fixed price delivery.',
          fixedPrice: 2999,
          deliveryDays: 5,
          revisions: 1,
          features: ['Homepage'],
        },
      ],
    },
  });
  assert.equal(createdGig.status, 201, JSON.stringify(createdGig.json));
  const createdPublic = await request(base, `/api/gigs/${createdGig.json.gig.id}`);
  assert.equal(createdPublic.status, 404);
  check('a pending provider can use the dashboard and create a gig that stays private');

  const providerForbidden = await request(base, `/api/admin/providers/${providerId}/approve`, {
    method: 'POST',
    token: providerToken,
  });
  const customerForbidden = await request(base, `/api/admin/providers/${providerId}/approve`, {
    method: 'POST',
    token: customerToken,
  });
  assert.equal(providerForbidden.status, 403);
  assert.equal(customerForbidden.status, 403);
  const badId = await request(base, '/api/admin/providers/not-an-id/approve', {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(badId.status, 400);
  const approveCustomer = await request(base, `/api/admin/providers/${customerDoc._id}/approve`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(approveCustomer.status, 404);
  const customerAfter = await User.findById(customerDoc._id).lean();
  assert.equal(Object.hasOwn(customerAfter, 'providerApprovalStatus'), false);
  const missingReason = await request(base, `/api/admin/providers/${providerId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: {},
  });
  assert.equal(missingReason.status, 400);
  const rejectLegacy = await request(base, `/api/admin/providers/${legacy._id}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { reason: 'Should not apply' },
  });
  assert.equal(rejectLegacy.status, 409);
  const legacyAfterReject = await User.findById(legacy._id).lean();
  assert.equal(Object.hasOwn(legacyAfterReject, 'providerApprovalStatus'), false);
  check('approval actions are admin-only and cannot approve a customer or legacy record by mistake');

  const statsBefore = await request(base, '/api/admin/stats', authHeader(adminToken));
  assert.equal(statsBefore.json.pendingProviders, 1);
  const pendingList = await request(base, '/api/admin/users?approval=pending', authHeader(adminToken));
  assert.equal(pendingList.json.users.length, 1);
  assert.equal(pendingList.json.users[0].providerApprovalStatus, 'pending');
  assert.equal(pendingList.json.users[0].profileReview.complete, false);
  assert.equal(
    pendingList.json.users[0].profileReview.missingRequired.some((item) => item.label === 'Certifications'),
    true,
  );
  const pendingDetail = await request(base, `/api/admin/users/${providerId}`, authHeader(adminToken));
  assert.equal(pendingDetail.status, 200);
  assert.equal(pendingDetail.json.profileReview.complete, false);
  assert.equal(
    pendingDetail.json.profileReview.fields.some(
      (item) => item.label === 'Certifications' && item.filled === false,
    ),
    true,
  );
  const providerMessage = await request(base, `/api/admin/providers/${providerId}/message`, {
    method: 'POST',
    token: adminToken,
    body: { message: 'Please complete your certifications and education before approval.' },
  });
  assert.equal(providerMessage.status, 200, JSON.stringify(providerMessage.json));
  assert.equal(providerMessage.json.sent, true);
  const providerNotice = await Notification.findOne({
    userId: providerId,
    title: 'Update your provider profile',
  }).lean();
  assert.ok(providerNotice);
  assert.equal(
    providerNotice.message,
    'Please complete your certifications and education before approval.',
  );
  assert.equal(providerNotice.link, '/profile');
  const legacyUsers = await request(base, '/api/admin/users?approval=legacy', authHeader(adminToken));
  const legacyIds = legacyUsers.json.users.map((item) => item.id);
  assert.equal(legacyIds.includes(String(legacy._id)), true);
  assert.equal(legacyIds.includes(providerId), false);
  assert.equal(legacyUsers.json.users.every((item) => item.providerApprovalStatus === null), true);
  check('admin review exposes missing fields and can message the provider');

  primeLandingCacheForTests({ categories: [], popularServices: [{ id: 'stale-cache', providerId: 'stale' }] });
  const cached = await request(base, '/api/landing');
  assert.equal(cached.headers.get('x-landing-cache'), 'HIT');
  assert.equal(cached.json.popularServices[0].id, 'stale-cache');
  const rejected = await request(base, `/api/admin/providers/${providerId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { reason: 'Portfolio needs a real project link.' },
  });
  assert.equal(rejected.status, 200);
  assert.equal(rejected.json.changed, true);
  assert.equal(rejected.json.user.providerApprovalStatus, 'rejected');
  const rejectedAgain = await request(base, `/api/admin/providers/${providerId}/reject`, {
    method: 'POST',
    token: adminToken,
    body: { reason: 'Portfolio needs a real project link.' },
  });
  assert.equal(rejectedAgain.json.changed, false);
  const rejectionMails = calls.filter((call) => call.key.includes(`${providerId}:rejected:`));
  assert.equal(rejectionMails.length, 1);
  assert.equal(rejectionMails[0].text.includes('Portfolio needs a real project link.'), true);
  const afterReject = await request(base, '/api/landing');
  assert.equal(afterReject.headers.get('x-landing-cache'), 'MISS');
  assert.equal(JSON.stringify(afterReject.json).includes('stale-cache'), false);
  assert.equal(afterReject.json.popularServices.some((item) => item.providerId === providerId), false);
  const meRejected = await request(base, '/api/users/me', authHeader(providerToken));
  assert.equal(meRejected.json.user.providerApprovalStatus, 'rejected');
  assert.equal(meRejected.json.user.providerRejectionReason, 'Portfolio needs a real project link.');
  check('rejection hides the provider, clears the landing cache, and does not duplicate email');

  const resubmit = await request(base, '/api/provider/approval/resubmit', {
    method: 'POST',
    token: providerToken,
  });
  assert.equal(resubmit.status, 200);
  assert.equal(resubmit.json.user.providerApprovalStatus, 'pending');
  assert.equal(resubmit.json.user.providerRejectionReason, '');
  const resubmitted = await User.findById(providerId).lean();
  assert.equal(resubmitted.providerReviewGeneration, 2);
  const reviewNotes = await Notification.find({ userId: admin._id }).sort({ createdAt: 1 }).lean();
  assert.equal(reviewNotes.length, 2);
  assert.equal(reviewNotes[1].message.includes('requested another provider review'), true);
  const stillHidden = await request(base, `/api/users/${providerId}/profile`, authHeader(customerToken));
  assert.equal(stillHidden.status, 404);
  check('resubmission returns the provider to pending and notifies admins once');

  failTransport = true;
  const callsBeforeFailure = calls.length;
  const approved = await request(base, `/api/admin/providers/${providerId}/approve`, {
    method: 'POST',
    token: adminToken,
    body: {},
  });
  assert.equal(approved.status, 200);
  assert.equal(approved.json.changed, true);
  const approvedDoc = await User.findById(providerId).lean();
  assert.equal(approvedDoc.providerApprovalStatus, 'approved');
  const failedClaim = await ProviderApprovalNotice.findOne({
    providerId,
    event: 'approved',
    status: 'failed',
  }).lean();
  assert.ok(failedClaim);
  assert.equal(failedClaim.recoveryClosed, true);
  assert.equal(calls.length, callsBeforeFailure + 2);
  const closedCount = calls.length;
  await recoverProviderApprovalNotices();
  assert.equal(calls.length, closedCount);
  await ProviderApprovalNotice.updateOne(
    { _id: failedClaim._id },
    { $set: { status: 'failed', attemptCount: 1, recoveryClosed: false, lockedUntil: null } },
  );
  failTransport = false;
  await recoverProviderApprovalNotices();
  const approvalMails = calls.filter((call) => call.key.includes(`${providerId}:approved:`));
  assert.equal(approvalMails.length, 3);
  assert.equal(approvalMails[2].subject.includes('approved'), true);
  const sentClaim = await ProviderApprovalNotice.findOne({
    providerId,
    event: 'approved',
    status: 'sent',
  }).lean();
  assert.ok(sentClaim);
  const afterRecover = calls.length;
  await recoverProviderApprovalNotices();
  assert.equal(calls.length, afterRecover);
  const repeated = await request(base, `/api/admin/providers/${providerId}/approve`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(repeated.json.changed, false);
  assert.equal(calls.length, afterRecover);
  const visibleProfile = await request(base, `/api/users/${providerId}/profile`, authHeader(customerToken));
  const visibleGig = await request(base, `/api/gigs/${pendingGig._id}`);
  assert.equal(visibleProfile.status, 200);
  assert.equal(visibleGig.status, 200);
  check('email failure keeps approval, and recovery sends one approval email');

  primeLandingCacheForTests({ categories: [], popularServices: [{ id: 'stale-after-approval' }] });
  const secondProviderSignup = await request(base, '/api/auth/signup', {
    method: 'POST',
    body: {
      name: 'Second Provider',
      email: 'approval.provider.two@example.com',
      phone: '+14155552672',
      phoneCountry: 'IN',
      password: PASSWORD,
      role: 'provider',
      categories: ['Website Development'],
      skills: ['Node'],
    },
  });
  const secondVerify = await request(base, '/api/auth/verify-otp', {
    method: 'POST',
    body: { email: 'approval.provider.two@example.com', otp: process.env.DEV_OTP },
  });
  const secondId = secondProviderSignup.json.user.id;
  const [firstApprove, secondApprove] = await Promise.all([
    request(base, `/api/admin/providers/${secondId}/approve`, { method: 'POST', token: adminToken }),
    request(base, `/api/admin/providers/${secondId}/approve`, { method: 'POST', token: adminToken }),
  ]);
  const changedFlags = [firstApprove.json.changed, secondApprove.json.changed].sort();
  assert.deepEqual(changedFlags, [false, true]);
  const secondMails = calls.filter((call) => call.key.includes(`${secondId}:approved:`));
  assert.equal(secondMails.length, 1);
  assert.equal(secondVerify.status, 200);
  const freshLanding = await request(base, '/api/landing');
  assert.equal(freshLanding.headers.get('x-landing-cache'), 'MISS');
  assert.equal(JSON.stringify(freshLanding.json).includes('stale-after-approval'), false);
  check('concurrent approval sends one email and clears a stale landing cache');

  const legacyLoaded = await User.findById(legacy._id);
  legacyLoaded.name = 'Legacy Provider';
  await legacyLoaded.save();
  const legacySaved = await User.findById(legacy._id).lean();
  assert.equal(Object.hasOwn(legacySaved, 'providerApprovalStatus'), false);
  const legacyStillVisible = await request(base, `/api/users/${legacy._id}/profile`, authHeader(customerToken));
  assert.equal(legacyStillVisible.status, 200);
  check('saving a legacy provider does not add an approval field');

  assert.equal(liveEmailAttemptCount(), 0);
  check('tests never call live Resend');

  console.log(`\n${passed} provider approval checks passed`);
} finally {
  await settleConnectionRequestJobs().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
  await disconnectDb();
  await memory.stop();
}
