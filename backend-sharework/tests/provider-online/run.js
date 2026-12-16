import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5088';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTPROVIDERONLINE';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretprovideronline';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_provider_online';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://admindev.thesharework.com/';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();
const { assertIsolatedTestEnvironment, liveEmailAttemptCount } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { setIo } = await import('../../src/config/socketRegistry.js');
const ConnectionRequest = (await import('../../src/models/ConnectionRequest.js')).default;
const ProviderOnlineNotification = (await import('../../src/models/ProviderOnlineNotification.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { getConnectionRequest, openConnectionRequest, updateConnectionRequestStatus } = await import(
  '../../src/services/connectionRequest.service.js'
);
const { toggleOnlineStatus } = await import('../../src/services/provider.service.js');
const { settleProviderOnlineJobs, setProviderOnlineTransportForTests } = await import(
  '../../src/services/providerOnlineEmail.service.js'
);
const { renderAdminProviderOnlineEmail, buildAdminRequestUrl } = await import(
  '../../src/services/connectionRequestTemplates.js'
);
const { handleProviderDisconnect, handleUpdateOnlineStatus } = await import('../../src/sockets/chat.socket.js');
const { resetProviderSocketsForTests, trackProviderSocket } = await import('../../src/sockets/providerPresence.js');

const sends = [];
const events = [];
setProviderOnlineTransportForTests(async (payload, options) => {
  sends.push({ payload, options });
  return { data: { id: `online_${sends.length}` }, error: null };
});
setIo({
  emit(event, payload) {
    events.push({ event, payload });
  },
});

let seq = 0;
const makeUser = (role, extra = {}) => {
  seq += 1;
  return User.create({
    name: extra.name || `${role} ${seq}`,
    email: extra.email || `${role}-${seq}@sharework.test`,
    phone: `7${String(seq).padStart(9, '0')}`,
    passwordHash: 'hash',
    role,
    isVerified: extra.isVerified !== false,
    isBanned: Boolean(extra.isBanned),
  });
};

const setPresence = (providerId, onlineStatus) =>
  ProviderProfile.findOneAndUpdate(
    { userId: providerId },
    {
      $set: {
        userId: providerId,
        title: 'Provider',
        categories: ['Website Development'],
        startingPrice: 2999,
        'availability.onlineStatus': onlineStatus,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

const customerActor = (user) => ({ id: String(user._id), role: 'customer' });

const mailFor = (requestId, from = 0) =>
  sends.slice(from).filter((item) => String(item.payload.subject).includes(String(requestId)));

let failed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || 'failed');
  }
};

await test('provider online template keeps the admin link rules', () => {
  const requestId = '507f1f77bcf86cd799439011';
  const missing = renderAdminProviderOnlineEmail({
    requestId,
    customerName: 'Ann & <script>',
    providerName: 'Provider',
    providerId: '507f1f77bcf86cd799439012',
    status: 'pending',
    availability: 'Online',
    updatedAt: new Date('2026-10-10T00:00:00.000Z'),
    adminUrl: null,
  });
  assert.equal(missing.subject, `Provider online for Request ${requestId} — ShareWork`);
  assert.equal(missing.html.includes('<script>'), false);
  assert.equal(missing.html.includes('&lt;script&gt;'), true);
  assert.equal(missing.html.includes('Ann &amp;'), true);
  assert.equal(missing.text.includes('does not mean the provider has accepted'), true);
  assert.equal(missing.text.includes('Admin Panel link is not configured'), true);
  assert.equal(missing.html.includes('Review request'), false);
  assert.equal(buildAdminRequestUrl(requestId, 'javascript:alert(1)'), null);
  const linked = renderAdminProviderOnlineEmail({
    requestId,
    customerName: 'Ann',
    providerName: 'Provider',
    providerId: '507f1f77bcf86cd799439012',
    status: 'pending',
    availability: 'Online',
    updatedAt: new Date('2026-10-10T00:00:00.000Z'),
    adminUrl: `http://admindev.thesharework.com/connection-requests/${requestId}`,
  });
  assert.equal(linked.text.includes(`/connection-requests/${requestId}`), true);
});

await connectDb();
await ConnectionRequest.init();
await ProviderOnlineNotification.init();

const customer = await makeUser('customer', { name: 'Ann Customer' });
const provider = await makeUser('provider', { name: 'Pat Provider' });
const idleProvider = await makeUser('provider', { name: 'Idle Provider' });
const admin = await makeUser('admin', { email: 'ops-admin@sharework.test', name: 'Ops Admin' });
const bannedAdmin = await makeUser('admin', { email: 'banned-admin@sharework.test', isBanned: true });
await setPresence(provider._id, 'offline');
await setPresence(idleProvider._id, 'offline');

await test('a real offline to online transition emails admin for a pending request', async () => {
  resetProviderSocketsForTests();
  const before = sends.length;
  const opened = await openConnectionRequest(customerActor(customer), { providerId: String(provider._id) });
  assert.equal(opened.request.status, 'pending');
  assert.notEqual(String(opened.request._id), opened.conversation.id);
  await toggleOnlineStatus(provider._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  const mail = mailFor(opened.request._id, before);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].payload.to[0], admin.email);
  assert.equal(mail.some((item) => item.payload.to[0] === customer.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === bannedAdmin.email), false);
  assert.equal(mail[0].payload.text.includes(String(opened.request._id)), true);
  assert.equal(mail[0].payload.text.includes(String(provider._id)), true);
  assert.equal(mail[0].payload.text.includes('Ann Customer'), true);
  assert.equal(mail[0].payload.text.includes('Pat Provider'), true);
  assert.equal(mail[0].payload.text.includes('Pending'), true);
  assert.equal(mail[0].payload.text.includes('Online'), true);
  assert.equal(mail[0].options.idempotencyKey.includes(String(opened.request._id)), true);
  const detail = await getConnectionRequest(opened.request._id);
  assert.equal(detail.request.status, 'pending');
  assert.equal(detail.notifications.some((item) => item.event === 'admin_provider_online' && item.status === 'sent'), true);
  const user = await User.findById(provider._id).lean();
  assert.equal(user.isOnline, true);
  assert.equal(events.some((item) => item.event === 'online_status' && item.payload.status === 'online'), true);
});

await test('repeated online events and the same pending episode do not send again', async () => {
  const request = await ConnectionRequest.findOne({ providerId: provider._id, status: 'pending' });
  const before = sends.length;
  await toggleOnlineStatus(provider._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  await toggleOnlineStatus(provider._id, { onlineStatus: 'offline' });
  await settleProviderOnlineJobs();
  await toggleOnlineStatus(provider._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  const socket = { userId: String(provider._id), userRole: 'provider', id: 'tab-repeat' };
  trackProviderSocket(socket.userId, socket.id);
  await handleUpdateOnlineStatus(socket, { status: 'online' });
  await settleProviderOnlineJobs();
  assert.equal(mailFor(request._id, before).length, 0);
  assert.equal((await getConnectionRequest(request._id)).request.status, 'pending');
});

await test('a later pending episode can notify again', async () => {
  const request = await ConnectionRequest.findOne({ providerId: provider._id, status: 'pending' });
  await updateConnectionRequestStatus({ id: String(admin._id) }, request._id, { status: 'connecting' });
  await updateConnectionRequestStatus({ id: String(admin._id) }, request._id, { status: 'pending', reason: 'Still waiting' });
  await toggleOnlineStatus(provider._id, { onlineStatus: 'offline' });
  await settleProviderOnlineJobs();
  const before = sends.length;
  await toggleOnlineStatus(provider._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  const mail = mailFor(request._id, before);
  assert.equal(mail.length, 1);
  assert.equal(mail[0].payload.to[0], admin.email);
  assert.equal((await getConnectionRequest(request._id)).request.status, 'pending');
  const claims = await ProviderOnlineNotification.find({ requestId: request._id, recipientId: admin._id }).lean();
  assert.equal(claims.length, 2);
  assert.notEqual(claims[0].episodeMs, claims[1].episodeMs);
});

await test('online with no relevant pending request does not email', async () => {
  const before = sends.length;
  await toggleOnlineStatus(idleProvider._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  assert.equal(sends.length, before);
  const connecting = await makeUser('provider');
  await setPresence(connecting._id, 'online');
  const opened = await openConnectionRequest(customerActor(customer), { providerId: String(connecting._id) });
  assert.equal(opened.request.status, 'connecting');
  await toggleOnlineStatus(connecting._id, { onlineStatus: 'offline' });
  await toggleOnlineStatus(connecting._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  assert.equal(mailFor(opened.request._id, before).length, 0);
  await updateConnectionRequestStatus({ id: String(admin._id) }, opened.request._id, { status: 'failed', reason: 'Closed' });
  await toggleOnlineStatus(connecting._id, { onlineStatus: 'offline' });
  await toggleOnlineStatus(connecting._id, { onlineStatus: 'online' });
  await settleProviderOnlineJobs();
  assert.equal(mailFor(opened.request._id, before).length, 0);
  assert.equal((await getConnectionRequest(opened.request._id)).request.status, 'failed');
});

await test('one of several sockets disconnecting does not mark the provider offline', async () => {
  resetProviderSocketsForTests();
  const before = sends.length;
  await setPresence(idleProvider._id, 'online');
  await User.updateOne({ _id: idleProvider._id }, { $set: { isOnline: true } });
  trackProviderSocket(idleProvider._id, 'tab-a');
  trackProviderSocket(idleProvider._id, 'tab-b');
  await handleProviderDisconnect(
    { userRole: 'provider', userId: String(idleProvider._id), id: 'tab-a' },
    { emit() {} },
  );
  let profile = await ProviderProfile.findOne({ userId: idleProvider._id }).lean();
  assert.equal(profile.availability.onlineStatus, 'online');
  await handleProviderDisconnect(
    { userRole: 'provider', userId: String(idleProvider._id), id: 'tab-b' },
    { emit() {} },
  );
  await settleProviderOnlineJobs();
  profile = await ProviderProfile.findOne({ userId: idleProvider._id }).lean();
  assert.equal(profile.availability.onlineStatus, 'offline');
  assert.equal(sends.length, before);
  const user = await User.findById(idleProvider._id).lean();
  assert.equal(user.isOnline, false);
});

assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('provider online tests passed');
