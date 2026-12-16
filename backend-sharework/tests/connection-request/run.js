import assert from 'node:assert/strict';
import http from 'node:http';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5077';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTCONNECTIONREQ';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretconnection';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_connection_request';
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
const { createApp } = await import('../../src/app.js');
const { packagesForCategory } = await import('../../src/constants/gigPackages.js');
const AdminAuditLog = (await import('../../src/models/AdminAuditLog.js')).default;
const ConnectionRequest = (await import('../../src/models/ConnectionRequest.js')).default;
const ConnectionRequestNotification = (await import('../../src/models/ConnectionRequestNotification.js')).default;
const Conversation = (await import('../../src/models/Conversation.js')).default;
const FirstContactEmail = (await import('../../src/models/FirstContactEmail.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const ResumedConversationEmail = (await import('../../src/models/ResumedConversationEmail.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { createConversation, sendMessage } = await import('../../src/services/conversation.service.js');
const { settleFirstContactJobs } = await import('../../src/services/firstContactEmail.service.js');
const { FIRST_CONTACT_COPY, setFirstContactTransportForTests } = await import('../../src/services/mail.service.js');
const {
  customerNoticeFor,
  getConnectionRequest,
  listConnectionRequests,
  openConnectionRequest,
  updateConnectionRequestStatus,
} = await import('../../src/services/connectionRequest.service.js');
const {
  recoverConnectionRequestEmails,
  scheduleConnectionRequestEmails,
  settleConnectionRequestJobs,
  setConnectionRequestTransportForTests,
} = await import('../../src/services/connectionRequestEmail.service.js');
const {
  buildAdminRequestUrl,
  renderAdminNewRequestEmail,
  renderCustomerConfirmationEmail,
  renderCustomerPendingEmail,
} = await import('../../src/services/connectionRequestTemplates.js');

const sends = [];
const seen = new Set();
setConnectionRequestTransportForTests(async (payload, options) => {
  sends.push({ payload, options });
  const to = payload.to[0];
  if (to.startsWith('throw-once@') && !seen.has(to)) {
    seen.add(to);
    throw new Error('timeout');
  }
  if (to.startsWith('fail-always@')) {
    return { error: { message: 'rejected' } };
  }
  if (to.startsWith('fail-once@') && !seen.has(to)) {
    seen.add(to);
    return { error: { message: 'rejected' } };
  }
  return { data: { id: `email_${sends.length}` }, error: null };
});
setFirstContactTransportForTests(async (payload, options) => {
  sends.push({ payload, options, channel: 'first-contact' });
  return { data: { id: 'first-contact' }, error: null };
});

await connectDb();
await ConnectionRequest.init();
await ConnectionRequestNotification.init();

const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));

let seq = 0;
const makeUser = (role, extra = {}) => {
  seq += 1;
  return User.create({
    name: extra.name || `${role} ${seq}`,
    email: extra.email || `${role}-${seq}@sharework.test`,
    phone: `8${String(seq).padStart(9, '0')}`,
    passwordHash: 'hash',
    role,
    isVerified: extra.isVerified !== false,
    isBanned: Boolean(extra.isBanned),
    isOnline: Boolean(extra.isOnline),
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

const makeGig = (providerId) => {
  const fixedPrice = packagesForCategory('Website Development')['Fixed price'];
  return Gig.create({
    providerId,
    title: 'Website <gig>',
    category: 'Website Development',
    description: 'Deterministic website gig for the connection-request test.',
    packages: [
      {
        name: 'Fixed price',
        description: 'Fixed price package',
        fixedPrice,
        deliveryDays: 7,
        revisions: 1,
        features: [],
      },
    ],
  });
};

const customerActor = (user) => ({ id: String(user._id), role: 'customer' });

const requestJson = ({ method = 'GET', path, token, body }) =>
  new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: server.address().port,
        path,
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString();
          resolve({ status: res.statusCode, body: text ? JSON.parse(text) : null, text });
        });
      },
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });

const mailFor = (requestId, from = 0) =>
  sends.slice(from).filter((item) => !item.channel && String(item.payload.subject).includes(String(requestId)));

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

const requestId = '507f1f77bcf86cd799439011';
const sample = {
  requestId,
  customerName: 'Ann & <script>',
  customerEmail: 'ann@sharework.test',
  providerName: 'Provider',
  serviceName: '',
  status: 'pending',
  createdAt: new Date('2026-10-10T00:00:00.000Z'),
  adminUrl: null,
  customerUrl: 'https://sharework-customer-provider.vercel.app/',
};

await test('templates escape html and omit a missing admin link', () => {
  const admin = renderAdminNewRequestEmail(sample);
  assert.equal(admin.subject, `New Connection Request ${requestId} — ShareWork`);
  assert.equal(admin.html.includes('<script>'), false);
  assert.equal(admin.html.includes('&lt;script&gt;'), true);
  assert.equal(admin.html.includes('Ann &amp;'), true);
  assert.equal(admin.html.includes('Not specified'), true);
  assert.equal(admin.text.includes('Not specified'), true);
  assert.equal(admin.html.includes('Review request'), false);
  assert.equal(admin.text.includes('Admin Panel link is not configured'), true);
  assert.equal(buildAdminRequestUrl(requestId, 'http://admindev.thesharework.com/?token=secret'), null);
  assert.equal(buildAdminRequestUrl(requestId, 'javascript:alert(1)'), null);
  const linked = buildAdminRequestUrl(requestId, 'http://admindev.thesharework.com/');
  assert.equal(linked, `http://admindev.thesharework.com/connection-requests/${requestId}`);
  const pending = renderCustomerPendingEmail({ ...sample, customerUrl: 'https://sharework-customer-provider.vercel.app/' });
  assert.equal(pending.subject, `Your ShareWork Connection Request ${requestId}`);
  assert.equal(
    pending.text.includes('The Provider is currently unavailable, so your request is pending.'),
    true,
  );
  assert.equal(pending.text.includes('minute'), false);
  const connecting = renderCustomerConfirmationEmail({
    ...sample,
    status: 'connecting',
    serviceName: 'Website <gig>',
    customerUrl: `https://sharework-customer-provider.vercel.app/?conversation=${requestId}`,
  });
  assert.equal(connecting.html.includes('Website &lt;gig&gt;'), true);
  assert.equal(connecting.text.includes('does not mean the provider has accepted'), true);
});

const customer = await makeUser('customer', { name: 'Ann & <script>' });
const provider = await makeUser('provider', { isOnline: true });
const otherProvider = await makeUser('provider');
const admin = await makeUser('admin', { email: 'ops-admin@sharework.test' });
const bannedAdmin = await makeUser('admin', { email: 'banned-admin@sharework.test', isBanned: true });
const unverifiedAdmin = await makeUser('admin', { email: 'unverified-admin@sharework.test', isVerified: false });
const invalidAdmin = await makeUser('admin', { email: 'not-an-email' });
await setPresence(provider._id, 'offline');

await test('request id is separate and offline presence stays pending', async () => {
  const before = sends.length;
  const audits = await AdminAuditLog.countDocuments({ action: 'connection_request.update_status' });
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(provider._id) });
  assert.equal(result.created, true);
  assert.equal(result.notify, true);
  assert.notEqual(String(result.request._id), result.conversation.id);
  assert.equal(result.request.status, 'pending');
  assert.equal(result.request.availabilitySnapshot, 'offline');
  assert.equal(result.request.conversationId.toString(), result.conversation.id);
  assert.equal(customerNoticeFor(result.request).includes('currently unavailable'), true);
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  const mail = mailFor(result.request._id, before);
  assert.equal(mail.length, 1);
  assert.equal(mail.some((item) => item.payload.to[0] === admin.email), true);
  assert.equal(mail.some((item) => item.payload.to[0] === customer.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === provider.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === bannedAdmin.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === unverifiedAdmin.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === invalidAdmin.email), false);
  assert.equal(mail.some((item) => item.payload.html.includes('&lt;script&gt;')), true);
  assert.equal(mail.some((item) => item.payload.html.includes(`connection-requests/${result.request._id}`)), true);
  assert.equal(await AdminAuditLog.countDocuments({ action: 'connection_request.update_status' }), audits);
  assert.equal(await FirstContactEmail.countDocuments(), 0);
});

await test('duplicate clicks reuse the open request and do not send another email', async () => {
  const before = sends.length;
  const again = await openConnectionRequest(customerActor(customer), { providerId: String(provider._id) });
  assert.equal(again.created, false);
  assert.equal(again.notify, false);
  assert.equal(await Conversation.countDocuments({ participants: customer._id }), 1);
  assert.equal(await ConnectionRequest.countDocuments({ customerId: customer._id, providerId: provider._id }), 1);
  const parallel = await Promise.all(
    Array.from({ length: 5 }, () => openConnectionRequest(customerActor(customer), { providerId: String(provider._id) })),
  );
  assert.equal(new Set(parallel.map((item) => String(item.request._id))).size, 1);
  assert.equal(parallel.some((item) => item.notify), false);
  await settleConnectionRequestJobs();
  assert.equal(mailFor(again.request._id, before).length, 0);
});

await test('online provider moves the same request to connecting without a second email', async () => {
  const before = sends.length;
  await User.updateOne({ _id: provider._id }, { isOnline: false });
  await setPresence(provider._id, 'online');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(provider._id) });
  assert.equal(result.notify, false);
  assert.equal(result.request.status, 'connecting');
  assert.equal(result.request.availabilitySnapshot, 'online');
  assert.notEqual(result.request.status, 'connected');
  await settleConnectionRequestJobs();
  assert.equal(mailFor(result.request._id, before).length, 0);
});

await test('busy presence stays pending even when the user flag is online', async () => {
  await setPresence(otherProvider._id, 'busy');
  await User.updateOne({ _id: otherProvider._id }, { isOnline: true });
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(otherProvider._id) });
  assert.equal(result.request.status, 'pending');
  assert.equal(result.request.availabilitySnapshot, 'busy');
  assert.equal(result.request.routing, 'provider_unavailable');
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
});

await test('a missing profile is unknown and pending', async () => {
  const quiet = await makeUser('provider');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(quiet._id) });
  assert.equal(result.request.status, 'pending');
  assert.equal(result.request.availabilitySnapshot, 'unknown');
  assert.equal(result.request.routing, 'presence_unknown');
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
});

await test('gig name is stored and a direct conversation does not create a request', async () => {
  const freshProvider = await makeUser('provider');
  const freshCustomer = await makeUser('customer');
  await setPresence(freshProvider._id, 'online');
  const gig = await makeGig(freshProvider._id);
  const direct = await createConversation(customerActor(freshCustomer), {
    providerId: String(freshProvider._id),
    gigId: String(gig._id),
  });
  assert.equal(await ConnectionRequest.countDocuments({ conversationId: direct.conversation.id }), 0);
  const result = await openConnectionRequest(customerActor(freshCustomer), {
    providerId: String(freshProvider._id),
    gigId: String(gig._id),
  });
  assert.equal(result.request.status, 'connecting');
  assert.equal(result.request.serviceName, 'Website <gig>');
  assert.equal(result.conversation.id, direct.conversation.id);
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  const mail = mailFor(result.request._id, 0);
  assert.equal(mail.some((item) => item.payload.text.includes('Website <gig>')), true);
  assert.equal(mail.some((item) => item.payload.html.includes('<gig>')), false);
});

await test('partial admin failure retries once and does not resend after success', async () => {
  const flaky = await makeUser('admin', { email: 'fail-once@sharework.test' });
  const before = sends.length;
  const localProvider = await makeUser('provider');
  await setPresence(localProvider._id, 'online');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(localProvider._id) });
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  const mail = mailFor(result.request._id, before);
  const flakySends = mail.filter((item) => item.payload.to[0] === flaky.email);
  const stableSends = mail.filter((item) => item.payload.to[0] === admin.email);
  assert.equal(flakySends.length, 2);
  assert.equal(stableSends.length, 1);
  assert.equal(flakySends[0].options.idempotencyKey, flakySends[1].options.idempotencyKey);
  const saved = await ConnectionRequestNotification.findOne({ recipientId: flaky._id, requestId: result.request._id });
  assert.equal(saved.status, 'sent');
  const after = sends.length;
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  assert.equal(mailFor(result.request._id, after).length, 0);
  await User.updateOne({ _id: flaky._id }, { isBanned: true });
});

await test('permanent transport failure stops at two attempts', async () => {
  const broken = await makeUser('admin', { email: 'fail-always@sharework.test' });
  const before = sends.length;
  const localProvider = await makeUser('provider');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(localProvider._id) });
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  const first = mailFor(result.request._id, before).filter((item) => item.payload.to[0] === broken.email);
  assert.equal(first.length, 2);
  const saved = await ConnectionRequestNotification.findOne({ recipientId: broken._id, requestId: result.request._id });
  assert.equal(saved.status, 'failed');
  assert.equal(saved.attemptCount, 2);
  const after = sends.length;
  await recoverConnectionRequestEmails();
  assert.equal(mailFor(result.request._id, after).filter((item) => item.payload.to[0] === broken.email).length, 0);
  await User.updateOne({ _id: broken._id }, { isBanned: true });
});

await test('a thrown send is retried and then sent once', async () => {
  const shaky = await makeUser('admin', { email: 'throw-once@sharework.test' });
  const before = sends.length;
  const localProvider = await makeUser('provider');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(localProvider._id) });
  await scheduleConnectionRequestEmails(result.request._id);
  await settleConnectionRequestJobs();
  const mail = mailFor(result.request._id, before).filter((item) => item.payload.to[0] === shaky.email);
  assert.equal(mail.length, 2);
  const saved = await ConnectionRequestNotification.findOne({ recipientId: shaky._id, requestId: result.request._id });
  assert.equal(saved.status, 'sent');
  await User.updateOne({ _id: shaky._id }, { isBanned: true });
});

await test('terminal requests can be replaced and invalid transitions are rejected', async () => {
  const open = await ConnectionRequest.findOne({ customerId: customer._id, providerId: provider._id });
  const updated = await updateConnectionRequestStatus(
    { id: String(admin._id) },
    open._id,
    { status: 'failed', reason: 'Provider did not respond' },
  );
  assert.equal(updated.request.status, 'failed');
  assert.equal(updated.request.allowedTransitions.length, 0);
  await assert.rejects(
    () => updateConnectionRequestStatus({ id: String(admin._id) }, open._id, { status: 'connecting' }),
    /Invalid connection request status change/,
  );
  const audit = await AdminAuditLog.findOne({ action: 'connection_request.update_status', targetId: String(open._id) });
  assert.equal(audit.previousState.status, 'connecting');
  assert.equal(audit.currentState.status, 'failed');
  const before = sends.length;
  await setPresence(provider._id, 'online');
  const next = await openConnectionRequest(customerActor(customer), { providerId: String(provider._id) });
  assert.equal(next.created, true);
  assert.notEqual(String(next.request._id), String(open._id));
  assert.equal(next.request.status, 'connecting');
  await scheduleConnectionRequestEmails(next.request._id);
  await settleConnectionRequestJobs();
  const replacedMail = mailFor(next.request._id, before);
  assert.equal(replacedMail.some((item) => item.payload.to[0] === admin.email), true);
  assert.equal(replacedMail.some((item) => item.payload.to[0] === customer.email), false);
  await updateConnectionRequestStatus({ id: String(admin._id) }, next.request._id, { status: 'connected' });
  const connected = await ConnectionRequest.findById(next.request._id);
  assert.ok(connected.connectedAt);
  await assert.rejects(
    () => updateConnectionRequestStatus({ id: String(admin._id) }, next.request._id, { status: 'pending' }),
    /Invalid connection request status change/,
  );
});

await test('admin list filters pages and hides the api from other roles', async () => {
  const page = await listConnectionRequests({ page: 1 });
  assert.equal(page.pageSize, 10);
  assert.equal(page.requests.length <= 10, true);
  const pending = await listConnectionRequests({ status: 'pending' });
  assert.equal(pending.requests.every((item) => item.status === 'pending'), true);
  const byId = await listConnectionRequests({ q: page.requests[0].id });
  assert.equal(byId.requests.some((item) => item.id === page.requests[0].id), true);
  const future = await listConnectionRequests({ from: new Date('2999-01-01T00:00:00.000Z') });
  assert.equal(future.total, 0);
  const customerToken = signAccessToken(customer);
  const providerToken = signAccessToken(provider);
  const adminToken = signAccessToken(admin);
  const denied = await requestJson({ path: '/api/admin/connection-requests', token: customerToken });
  assert.equal(denied.status, 403);
  const providerDenied = await requestJson({
    method: 'POST',
    path: '/api/connection-requests',
    token: providerToken,
    body: { providerId: String(provider._id) },
  });
  assert.equal(providerDenied.status, 403);
  const missing = await requestJson({
    method: 'POST',
    path: '/api/connection-requests',
    body: { providerId: String(provider._id) },
  });
  assert.equal(missing.status, 401);
  const badPage = await requestJson({ path: '/api/admin/connection-requests?page=0', token: adminToken });
  assert.equal(badPage.status, 400);
  const badRange = await requestJson({
    path: '/api/admin/connection-requests?from=2026-02-02T00:00:00.000Z&to=2026-01-01T00:00:00.000Z',
    token: adminToken,
  });
  assert.equal(badRange.status, 400);
  const forged = await requestJson({
    method: 'POST',
    path: '/api/connection-requests',
    token: customerToken,
    body: { providerId: String(otherProvider._id), customerId: String(admin._id) },
  });
  assert.equal(forged.status, 400);
  const created = await requestJson({
    method: 'POST',
    path: '/api/connection-requests',
    token: customerToken,
    body: { providerId: String(otherProvider._id) },
  });
  assert.equal(created.status, 200);
  assert.equal(created.text.includes(admin.email), false);
  assert.equal(created.text.includes('notifications'), false);
  assert.equal(created.body.connectionRequest.chatReady, false);
  const detail = await requestJson({
    path: `/api/admin/connection-requests/${created.body.connectionRequest.id}`,
    token: adminToken,
  });
  assert.equal(detail.status, 200);
  assert.equal(detail.body.request.customer.email, customer.email);
  assert.ok(Array.isArray(detail.body.notifications));
});

await test('startup recovery sends a missed request once', async () => {
  const localProvider = await makeUser('provider');
  await setPresence(localProvider._id, 'online');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(localProvider._id) });
  const before = sends.length;
  await recoverConnectionRequestEmails();
  const first = mailFor(result.request._id, before);
  assert.equal(first.some((item) => item.payload.to[0] === customer.email), false);
  assert.equal(first.some((item) => item.payload.to[0] === admin.email), true);
  const after = sends.length;
  await recoverConnectionRequestEmails();
  assert.equal(mailFor(result.request._id, after).length, 0);
});

await test('recovery closes unsent customer claims and keeps sent history', async () => {
  const localProvider = await makeUser('provider');
  await setPresence(localProvider._id, 'offline');
  const result = await openConnectionRequest(customerActor(customer), { providerId: String(localProvider._id) });
  const pendingKey = `connection-request:${result.request._id}:customer_pending:${customer._id}`;
  const sentKey = `connection-request:${result.request._id}:customer_confirmation:${customer._id}`;
  await ConnectionRequestNotification.create({
    requestId: result.request._id,
    event: 'customer_pending',
    recipientId: customer._id,
    recipientEmail: customer.email,
    idempotencyKey: pendingKey,
    status: 'pending',
    snapshotStatus: 'pending',
    attemptCount: 0,
    claimedAt: new Date(),
    recoveryClosed: false,
    resendMessageId: '',
  });
  await ConnectionRequestNotification.create({
    requestId: result.request._id,
    event: 'customer_confirmation',
    recipientId: customer._id,
    recipientEmail: customer.email,
    idempotencyKey: sentKey,
    status: 'sent',
    snapshotStatus: 'connecting',
    attemptCount: 1,
    claimedAt: new Date(),
    recoveryClosed: false,
    resendMessageId: 'already-sent',
  });
  const before = sends.length;
  await recoverConnectionRequestEmails();
  const mail = mailFor(result.request._id, before);
  assert.equal(mail.some((item) => item.payload.to[0] === customer.email), false);
  assert.equal(mail.some((item) => item.payload.to[0] === admin.email), true);
  const pending = await ConnectionRequestNotification.findOne({ idempotencyKey: pendingKey }).lean();
  const sent = await ConnectionRequestNotification.findOne({ idempotencyKey: sentKey }).lean();
  assert.equal(pending.status, 'pending');
  assert.equal(pending.recoveryClosed, true);
  assert.equal(sent.status, 'sent');
  assert.equal(sent.recoveryClosed, false);
  assert.equal(sent.resendMessageId, 'already-sent');
  assert.notEqual((await getConnectionRequest(result.request._id)).request.status, 'connected');
});

await test('first-contact and resumed mail stay on the message path', async () => {
  const before = sends.length;
  const thread = await Conversation.findOne({ participants: customer._id });
  await sendMessage(String(customer._id), String(thread._id), { type: 'text', content: 'Hello there' });
  await settleFirstContactJobs();
  const firstContact = sends.slice(before).filter((item) => item.channel === 'first-contact');
  assert.equal(firstContact.length, 1);
  assert.equal(firstContact[0].payload.subject, FIRST_CONTACT_COPY.subject);
  assert.equal(await ResumedConversationEmail.countDocuments({ conversationId: thread._id }), 0);
  const detail = await getConnectionRequest((await ConnectionRequest.findOne({ conversationId: thread._id }))._id);
  assert.notEqual(detail.request.status, 'connected');
});

await test('admin reads the full conversation transcript by conversation id', async () => {
  const adminToken = signAccessToken(admin);
  const customerToken = signAccessToken(customer);
  const thread = await Conversation.findOne({ participants: customer._id });
  await sendMessage(String(customer._id), String(thread._id), {
    type: 'text',
    content: 'Admin transcript hello',
  });
  await sendMessage(String(provider._id), String(thread._id), {
    type: 'text',
    content: 'Admin transcript reply',
  });

  const beforeUnread = await Conversation.findById(thread._id).lean();
  const res = await requestJson({
    path: `/api/admin/conversations/${thread._id}/messages?limit=100`,
    token: adminToken,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.conversation.id, String(thread._id));
  assert.equal(res.body.total >= 2, true);
  assert.equal(res.body.messages.some((item) => item.content === 'Admin transcript hello'), true);
  assert.equal(res.body.messages.some((item) => item.content === 'Admin transcript reply'), true);
  assert.equal(
    res.body.messages.some((item) => item.senderId === String(provider._id)),
    true,
  );

  // Reading as admin must not clear either participant's unread count.
  const afterUnread = await Conversation.findById(thread._id).lean();
  assert.deepEqual(afterUnread.unreadCount, beforeUnread.unreadCount);

  const denied = await requestJson({
    path: `/api/admin/conversations/${thread._id}/messages`,
    token: customerToken,
  });
  assert.equal(denied.status, 403);
  const unauthenticated = await requestJson({
    path: `/api/admin/conversations/${thread._id}/messages`,
  });
  assert.equal(unauthenticated.status, 401);
  const badId = await requestJson({
    path: '/api/admin/conversations/not-an-id/messages',
    token: adminToken,
  });
  assert.equal(badId.status, 400);
  const notFound = await requestJson({
    path: '/api/admin/conversations/507f1f77bcf86cd799439099/messages',
    token: adminToken,
  });
  assert.equal(notFound.status, 404);
});

await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('connection request tests passed');
