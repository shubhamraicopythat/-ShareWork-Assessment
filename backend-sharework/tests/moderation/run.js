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
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTMODERATION01';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretmoderation';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_moderation';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.ADMIN_APP_URL = 'http://admindev.thesharework.com/';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();
const { assertIsolatedTestEnvironment, liveEmailAttemptCount, sendWithResendClient } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { createApp } = await import('../../src/app.js');
const { disconnectUserSockets, emitToConversation, getIo, recheckConnectedSockets, setIo } = await import(
  '../../src/config/socketRegistry.js'
);
const { validateEnvironment } = await import('../../src/config/env.js');
const { buildAdminViolationUrl } = await import('../../src/services/moderationAlertTemplates.js');
const AdminAuditLog = (await import('../../src/models/AdminAuditLog.js')).default;
const Conversation = (await import('../../src/models/Conversation.js')).default;
const FirstContactEmail = (await import('../../src/models/FirstContactEmail.js')).default;
const LeakageLog = (await import('../../src/models/LeakageLog.js')).default;
const ModerationIncident = (await import('../../src/models/ModerationIncident.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const ModerationAlert = (await import('../../src/models/ModerationAlert.js')).default;
const Notification = (await import('../../src/models/Notification.js')).default;
const ResumedConversationEmail = (await import('../../src/models/ResumedConversationEmail.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { detectLeakage } = await import('../../src/utils/leakageDetection.js');
const { registerChatHandlers } = await import('../../src/sockets/chat.socket.js');
const { createAgreement, createConversation, sendMessage } = await import('../../src/services/conversation.service.js');
const { settleFirstContactJobs } = await import('../../src/services/firstContactEmail.service.js');
const { settleResumedConversationJobs } = await import('../../src/services/resumedConversationEmail.service.js');
const {
  setFirstContactTransportForTests,
  setResumedConversationTransportForTests,
} = await import('../../src/services/mail.service.js');
const {
  recoverModerationAlerts,
  setModerationTransportForTests,
  settleModerationAlerts,
} = await import('../../src/services/moderationAlert.service.js');
const { finalizeIncident, resolveDueIncidents } = await import('../../src/services/moderationCase.service.js');
const { setFileUploader } = await import('../../src/services/storage.service.js');

const contactSends = [];
const resumedSends = [];
const moderationSends = [];
setFirstContactTransportForTests(async (payload) => {
  contactSends.push(payload);
  return { data: { id: `fc_${contactSends.length}` }, error: null };
});
setResumedConversationTransportForTests(async (payload) => {
  resumedSends.push(payload);
  return { data: { id: `rs_${resumedSends.length}` }, error: null };
});
setModerationTransportForTests(async (payload) => {
  moderationSends.push(payload);
  return { data: { id: `mod_${moderationSends.length}` }, error: null };
});

const realtime = [];
const sockets = new Map();
const io = {
  auth: null,
  connection: null,
  use(fn) {
    this.auth = fn;
  },
  on(name, fn) {
    if (name === 'connection') this.connection = fn;
  },
  sockets: { sockets },
  to() {
    return {
      emit: (name) => realtime.push(name),
    };
  },
  emit() {},
};
setIo(io);
registerChatHandlers(io);

let uploads = 0;
setFileUploader(async (files) => {
  uploads += files.length;
  return files.map((file, index) => ({
    storageKey: `mem/${uploads}-${index}`,
    originalName: file.originalname,
    mimeType: file.mimetype || 'application/pdf',
    size: Number(file.size || file.buffer?.length || 1),
  }));
});

await connectDb();
await ModerationAlert.init();
await AdminAuditLog.init();

const server = createApp().listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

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

const openChat = async (customer, provider) => {
  const result = await createConversation(
    { id: String(customer._id), role: 'customer' },
    { providerId: String(provider._id) },
  );
  return result.conversation;
};

const providerSend = (provider, conversationId, content) =>
  sendMessage(String(provider._id), conversationId, { type: 'text', content });

const customerSend = (customer, conversationId, content) =>
  sendMessage(String(customer._id), conversationId, { type: 'text', content });

const api = async (path, { method = 'GET', token, body, form } = {}) => {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${path}`, { method, headers, body: payload });
  const text = await res.text();
  return { status: res.status, text, json: text ? JSON.parse(text) : null };
};

const flushDisconnect = () => new Promise((resolve) => setImmediate(resolve));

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

const admin = await makeUser('admin', { name: 'Moderation Admin', email: 'moderation-admin@sharework.test' });
const adminToken = signAccessToken(admin);

await test('detector matches common phone and email forms and skips ordinary numbers', async () => {
  const phones = [
    '9876543210',
    '+91 98765 43210',
    '+91-98765-43210',
    '(98765) 43210',
    '98765.43210',
    '+1 202 555 0123',
  ];
  for (const sample of phones) {
    const hit = detectLeakage(`please use ${sample} today`);
    assert.equal(hit?.detectedType, 'phone', sample);
    assert.equal(hit?.reasonCode, 'PHONE_NUMBER');
  }

  const email = detectLeakage('Contact me at alex@example.com');
  assert.equal(email?.detectedType, 'email');
  assert.equal(email?.reasonCode, 'EMAIL_ADDRESS');
  assert.equal(email.maskedContent.includes('alex@example.com'), false);

  for (const sample of [
    'price is 2999',
    'due 10/10/2026',
    'ref 507f1f77bcf86cd799439011',
    'code 1234567890',
    'name at domain dot com',
  ]) {
    assert.equal(detectLeakage(sample), null, sample);
  }

  const upi = detectLeakage('pay name@ybl');
  assert.equal(upi?.detectedType, 'upi');
  assert.equal(upi?.reasonCode, 'UPI_ID');
  const link = detectLeakage('See https://example.com/info');
  assert.equal(link?.detectedType, 'link');
  assert.equal(link?.reasonCode, 'EXTERNAL_LINK');
});

await test('provider phone and email block on the first violation and do not deliver', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider', { name: 'Phone Provider' });
  const chat = await openChat(customer, provider);
  const beforeContact = contactSends.length;
  const beforeResumed = resumedSends.length;
  const beforeRealtime = realtime.length;

  await assert.rejects(
    () => providerSend(provider, chat.id, 'Call 9876543210'),
    (error) => {
      assert.equal(error.details?.code, 'LEAKAGE_BLOCKED');
      assert.equal(error.details?.accountBlocked, true);
      assert.match(error.message, /not sent/);
      assert.equal(error.message.includes('9876543210'), false);
      return true;
    },
  );
  await settleFirstContactJobs();
  await settleResumedConversationJobs();
  await settleModerationAlerts();

  const fresh = await User.findById(provider._id).lean();
  assert.equal(fresh.isBanned, true);
  assert.match(fresh.bannedReason, /Phone number/i);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal(contactSends.length, beforeContact);
  assert.equal(resumedSends.length, beforeResumed);
  assert.equal(realtime.slice(beforeRealtime).includes('new_message'), false);
  assert.equal(await FirstContactEmail.countDocuments({ customerId: customer._id, providerId: provider._id }), 0);
  assert.equal(await ResumedConversationEmail.countDocuments({ providerId: provider._id }), 0);

  const log = await LeakageLog.findOne({ senderId: provider._id }).lean();
  assert.equal(log.content, '');
  assert.equal(log.reasonCode, 'PHONE_NUMBER');
  assert.equal(log.deliveryBlocked, true);
  assert.equal(log.accountBlocked, true);
  assert.equal(log.source, 'automatic');
  assert.equal(String(log.maskedContent).includes('9876543210'), false);

  const audit = await AdminAuditLog.findOne({
    action: 'provider.auto_blocked_for_contact_sharing',
    targetId: String(provider._id),
  }).lean();
  assert.equal(audit.source, 'system');
  assert.equal(audit.adminId, undefined);
  assert.equal(audit.metadata.violationId, String(log._id));

  const emailProvider = await makeUser('provider', { name: 'Email Provider' });
  const emailChat = await openChat(customer, emailProvider);
  await assert.rejects(() => providerSend(emailProvider, emailChat.id, 'Contact me at alex@example.com'));
  await settleModerationAlerts();
  assert.equal((await User.findById(emailProvider._id)).isBanned, true);
  assert.equal(await Message.countDocuments({ conversationId: emailChat.id }), 0);
  const emailLog = await LeakageLog.findOne({ senderId: emailProvider._id }).lean();
  assert.equal(emailLog.reasonCode, 'EMAIL_ADDRESS');
  assert.equal(emailLog.content, '');
});

await test('a second attempt does not repeat the ban audit or admin alerts', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider', { name: 'Race Provider' });
  const chat = await openChat(customer, provider);
  const results = await Promise.allSettled([
    providerSend(provider, chat.id, 'Use +91 98765 43210'),
    providerSend(provider, chat.id, 'Use +91-98765-43210'),
  ]);
  assert.equal(results.filter((item) => item.status === 'rejected').length, 2);
  await settleModerationAlerts();
  const audits = await AdminAuditLog.countDocuments({
    action: 'provider.auto_blocked_for_contact_sharing',
    targetId: String(provider._id),
  });
  assert.equal(audits, 1);
  const alerts = await ModerationAlert.countDocuments({ providerId: provider._id });
  assert.ok(alerts >= 2);

  await assert.rejects(
    () => providerSend(provider, chat.id, 'still alex@example.com'),
    (error) => error.details?.code === 'ACCOUNT_BLOCKED',
  );
  await settleModerationAlerts();
  assert.equal(
    await AdminAuditLog.countDocuments({
      action: 'provider.auto_blocked_for_contact_sharing',
      targetId: String(provider._id),
    }),
    1,
  );
  assert.equal(await ModerationAlert.countDocuments({ providerId: provider._id }), alerts);
});

await test('customer phone and email permanently block that customer only', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const beforeContact = contactSends.length;
  await assert.rejects(
    () => customerSend(customer, chat.id, 'Email me at person@gmail.com'),
    (error) => error.details?.accountBlocked === true,
  );
  await settleFirstContactJobs();
  await settleModerationAlerts();
  const freshCustomer = await User.findById(customer._id);
  const freshProvider = await User.findById(provider._id);
  assert.equal(freshCustomer.isBanned, true);
  assert.equal(freshCustomer.moderationStatus, 'permanent_block');
  assert.equal(freshProvider.isBanned, false);
  assert.equal(freshProvider.moderationStatus, 'active');
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  assert.equal(contactSends.length, beforeContact);
});

await test('upi permanently blocks the sender and ordinary links stay masked and delivered', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const beforeContact = contactSends.length;
  await assert.rejects(() => providerSend(provider, chat.id, 'pay shop@okicici'));
  assert.equal((await User.findById(provider._id)).isBanned, true);
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);

  const linkCustomer = await makeUser('customer');
  const linkProvider = await makeUser('provider');
  const linkChat = await openChat(linkCustomer, linkProvider);
  const saved = await customerSend(linkCustomer, linkChat.id, 'See https://example.com/info today');
  await settleFirstContactJobs();
  await settleResumedConversationJobs();
  assert.equal(saved.message.isMasked, true);
  assert.equal(saved.message.content.includes('https://example.com'), false);
  assert.equal((await User.findById(linkProvider._id)).isBanned, false);
  assert.equal(contactSends.length, beforeContact + 1);
  assert.equal(realtime.includes('new_message'), true);
});

await test('http rejects a provider phone before save and a later request stays rejected', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const token = signAccessToken(provider);
  const blocked = await api(`/api/conversations/${chat.id}/messages`, {
    method: 'POST',
    token,
    body: { type: 'text', content: '(98765) 43210' },
  });
  await settleModerationAlerts();
  assert.equal(blocked.status, 400);
  assert.equal(blocked.json.details.accountBlocked, true);
  assert.equal(blocked.json.details.code, 'LEAKAGE_BLOCKED');
  assert.equal(blocked.text.includes('9876543210'), false);
  assert.equal(blocked.text.includes('stack'), false);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);

  const again = await api(`/api/conversations/${chat.id}/messages`, {
    method: 'POST',
    token,
    body: { type: 'text', content: 'hello again' },
  });
  assert.equal(again.status, 403);
});

await test('socket ack reports the block, disconnects that provider, and rejects the next connection', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const handlers = {};
  const socket = {
    handshake: { auth: { token: signAccessToken(provider) }, headers: {} },
    events: [],
    disconnects: 0,
    on(event, fn) {
      handlers[event] = fn;
    },
    emit(event, payload) {
      this.events.push({ event, payload });
    },
    join() {},
    disconnect() {
      this.disconnects += 1;
      this.disconnected = true;
    },
  };
  await new Promise((resolve, reject) => {
    io.auth(socket, (error) => (error ? reject(error) : resolve()));
  });
  sockets.set('open-provider', socket);
  io.connection(socket);

  const ack = await new Promise((resolve) => {
    handlers.send_message({ conversationId: chat.id, type: 'text', content: '98765.43210' }, resolve);
  });
  assert.equal(ack.ok, false);
  assert.equal(ack.accountBlocked, true);
  assert.equal(ack.code, 'LEAKAGE_BLOCKED');
  assert.match(ack.message, /blocked/);
  assert.equal(ack.message.includes('98765'), false);
  assert.equal(socket.events.some((item) => item.event === 'error' && item.payload.accountBlocked), true);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  await flushDisconnect();
  assert.ok(socket.disconnects >= 1);

  const second = await new Promise((resolve) => {
    handlers.send_message({ conversationId: chat.id, type: 'text', content: 'hello' }, resolve);
  });
  assert.equal(second.ok, false);
  assert.equal(second.code, 'ACCOUNT_BLOCKED');

  const reconnect = {
    handshake: { auth: { token: signAccessToken(provider) }, headers: {} },
  };
  const authError = await new Promise((resolve) => {
    io.auth(reconnect, (error) => resolve(error));
  });
  assert.ok(authError);
  await settleModerationAlerts();
});

await test('file caption and filename are checked and binary bytes are not', async () => {
  const customer = await makeUser('customer');
  const captionProvider = await makeUser('provider');
  const captionChat = await openChat(customer, captionProvider);
  const beforeUploads = uploads;
  await assert.rejects(() =>
    sendMessage(String(captionProvider._id), captionChat.id, { type: 'file', content: 'notes' }, {
      originalname: '9876543210.pdf',
      mimetype: 'application/pdf',
      size: 4,
      buffer: Buffer.from('safe'),
    }),
  );
  assert.equal(uploads, beforeUploads);
  assert.equal((await User.findById(captionProvider._id)).isBanned, true);

  const nameProvider = await makeUser('provider');
  const nameChat = await openChat(customer, nameProvider);
  await assert.rejects(() =>
    sendMessage(String(nameProvider._id), nameChat.id, { type: 'file', content: 'Project notes' }, {
      originalname: 'reach-me@example.com.pdf',
      mimetype: 'application/pdf',
      size: 4,
      buffer: Buffer.from('safe'),
    }),
  );
  assert.equal((await User.findById(nameProvider._id)).isBanned, true);

  const byteProvider = await makeUser('provider');
  const byteChat = await openChat(customer, byteProvider);
  const saved = await sendMessage(
    String(byteProvider._id),
    byteChat.id,
    { type: 'file', content: 'Design file' },
    {
      originalname: 'layout.pdf',
      mimetype: 'application/pdf',
      size: 12,
      buffer: Buffer.from('call 9876543210'),
    },
  );
  assert.equal(Boolean(saved.message.id), true);
  assert.equal((await User.findById(byteProvider._id)).isBanned, false);

  const httpProvider = await makeUser('provider');
  const httpChat = await openChat(customer, httpProvider);
  const form = new FormData();
  form.set('type', 'file');
  form.set('content', 'Call 9876543210');
  form.set('file', new Blob(['plain'], { type: 'application/pdf' }), 'notes.pdf');
  const httpResult = await api(`/api/conversations/${httpChat.id}/messages`, {
    method: 'POST',
    token: signAccessToken(httpProvider),
    form,
  });
  assert.equal(httpResult.status, 400);
  assert.equal(httpResult.json.details.accountBlocked, true);
  assert.equal(await Message.countDocuments({ conversationId: httpChat.id }), 0);
  await settleModerationAlerts();
});

await test('agreement text uses the same provider block and does not change price handling', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await assert.rejects(() =>
    createAgreement(
      { id: String(provider._id), role: 'provider' },
      chat.id,
      {
        title: 'Website build',
        scope: 'Call 9876543210 about the homepage work',
        deliverables: ['Homepage'],
        fixedPrice: 2999,
        timelineDays: 7,
        revisions: 1,
        terms: 'Work stays inside ShareWork for this job.',
      },
    ),
  );
  assert.equal((await User.findById(provider._id)).isBanned, true);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);

  const linkProvider = await makeUser('provider');
  const linkChat = await openChat(customer, linkProvider);
  const created = await createAgreement(
    { id: String(linkProvider._id), role: 'provider' },
    linkChat.id,
    {
      title: 'See https://example.com/offer',
      scope: 'Build the marketing site and keep the work here.',
      deliverables: ['Homepage'],
      fixedPrice: 2999,
      timelineDays: 7,
      revisions: 1,
      terms: 'Payment stays in escrow until delivery.',
    },
  );
  assert.equal(created.message.agreement.fixedPrice, 2999);
  assert.equal(created.message.agreement.title.includes('https://example.com'), false);
  assert.equal((await User.findById(linkProvider._id)).isBanned, false);
  await settleModerationAlerts();
});

await test('admin alerts succeed, survive email failure, and stay idempotent', async () => {
  const sent = [...moderationSends].reverse().find((item) => /Chat safety review/.test(item.subject));
  assert.ok(sent);
  assert.match(sent.subject, /Chat safety review/);
  assert.equal(sent.subject.includes('@'), false);
  assert.equal(sent.text.includes('9876543210'), false);
  assert.equal(sent.html.includes('9876543210'), false);
  assert.match(sent.html, /http:\/\/admindev\.thesharework\.com\/violations\/[a-f0-9]{24}/i);
  const notice = await Notification.findOne({ userId: admin._id, type: 'system' }).lean();
  assert.ok(notice);
  assert.equal(notice.message.includes('@'), false);

  const failing = [];
  setModerationTransportForTests(async (payload) => {
    failing.push(payload);
    throw new Error('mail down');
  });
  const customer = await makeUser('customer');
  const provider = await makeUser('provider', { name: 'Failure Provider' });
  const chat = await openChat(customer, provider);
  await assert.rejects(() => providerSend(provider, chat.id, 'mail me at block@example.com'));
  await settleModerationAlerts();
  assert.equal((await User.findById(provider._id)).isBanned, true);
  const emailAlert = await ModerationAlert.findOne({ providerId: provider._id, channel: 'email' }).lean();
  assert.equal(emailAlert.status === 'failed' || emailAlert.status === 'unknown', true);
  assert.equal(emailAlert.recoveryClosed, true);
  await recoverModerationAlerts();
  const afterRecovery = await ModerationAlert.findById(emailAlert._id).lean();
  assert.equal(afterRecovery.attemptCount, emailAlert.attemptCount);
  setModerationTransportForTests(async (payload) => {
    moderationSends.push(payload);
    return { data: { id: 'mod_restored' }, error: null };
  });
});

await test('admin violation apis require an admin and support review actions', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider', { name: 'Listed Provider' });
  const outsider = await api('/api/admin/leakage-logs', { token: signAccessToken(customer) });
  assert.equal(outsider.status, 403);
  const providerDenied = await api('/api/admin/leakage-logs', { token: signAccessToken(provider) });
  assert.equal(providerDenied.status, 403);
  const anonymous = await api('/api/admin/leakage-logs');
  assert.equal(anonymous.status, 401);

  const chat = await openChat(customer, provider);
  await assert.rejects(() => providerSend(provider, chat.id, 'reach 9876543210'));
  await settleModerationAlerts();
  const log = await LeakageLog.findOne({ senderId: provider._id }).lean();
  await LeakageLog.create({
    conversationId: chat.id,
    senderId: provider._id,
    detectedType: 'phone',
    content: '9876543210',
    maskedContent: '**********',
    action: 'blocked',
  });

  const listed = await api(`/api/admin/leakage-logs?q=${encodeURIComponent('Listed Provider')}&detectedType=phone&action=blocked`, {
    token: adminToken,
  });
  assert.equal(listed.status, 200);
  assert.ok(listed.json.logs.length >= 1);
  assert.equal(listed.json.page, 1);
  assert.equal(listed.text.includes('9876543210'), false);
  assert.equal(Object.hasOwn(listed.json.logs[0], 'content'), false);

  const detail = await api(`/api/admin/leakage-logs/${log._id}`, { token: adminToken });
  assert.equal(detail.status, 200);
  assert.equal(detail.json.log.senderName, 'Listed Provider');
  assert.equal(detail.json.log.senderBanned, true);
  assert.equal(detail.json.log.violationCount >= 1, true);
  assert.equal(detail.text.includes('9876543210'), false);
  assert.equal(Object.hasOwn(detail.json.log, 'content'), false);
  assert.ok(detail.json.log.alerts.some((item) => item.channel === 'email' && item.status === 'sent'));

  const kept = await api(`/api/admin/leakage-logs/${log._id}/keep-blocked`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(kept.status, 200);
  assert.equal((await User.findById(provider._id)).isBanned, true);
  const keepAudit = await AdminAuditLog.findOne({ action: 'provider.keep_blocked', targetId: String(provider._id) }).lean();
  assert.equal(String(keepAudit.adminId), String(admin._id));
  assert.equal(keepAudit.source, 'admin');

  const restored = await api(`/api/admin/users/${provider._id}/ban`, {
    method: 'PUT',
    token: adminToken,
    body: { isBanned: false },
  });
  assert.equal(restored.status, 200);
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.ok(await LeakageLog.countDocuments({ senderId: provider._id }) >= 1);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  const unbanAudit = await AdminAuditLog.findOne({ action: 'user.unban', targetId: String(provider._id) }).lean();
  assert.equal(String(unbanAudit.adminId), String(admin._id));

  const pager = await makeUser('provider', { name: 'Pager Provider Unique' });
  const pagerCustomer = await makeUser('customer');
  const pagerChat = await openChat(pagerCustomer, pager);
  for (let index = 0; index < 11; index += 1) {
    await providerSend(pager, pagerChat.id, `See https://example.com/page-${index}`);
  }
  await settleFirstContactJobs();
  const pageOne = await api('/api/admin/leakage-logs?q=Pager%20Provider%20Unique&page=1', { token: adminToken });
  const pageTwo = await api('/api/admin/leakage-logs?q=Pager%20Provider%20Unique&page=2', { token: adminToken });
  assert.equal(pageOne.json.logs.length, 10);
  assert.equal(pageOne.json.total, 11);
  assert.equal(pageTwo.json.logs.length, 1);
});

await test('request-only holds the sender until the deadline and does not permanently block', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await assert.rejects(() => customerSend(customer, chat.id, 'please send me your number'));
  await settleModerationAlerts();
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  assert.equal((await User.findById(customer._id)).moderationStatus, 'temporary_hold');
  assert.equal((await User.findById(provider._id)).moderationStatus, 'active');
  assert.equal((await User.findById(customer._id)).isBanned, false);
  const incident = await ModerationIncident.findOne({ conversationId: chat.id });
  await resolveDueIncidents(new Date(incident.resolveAt.getTime() + 1000));
  await settleModerationAlerts();
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  assert.equal((await ModerationIncident.findById(incident._id)).status, 'exception');
});

await test('a contact link is rejected and is not an automatic permanent block', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await assert.rejects(() => providerSend(provider, chat.id, 'message me https://wa.me/919876543210'));
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.equal((await User.findById(provider._id)).moderationStatus, 'temporary_hold');
});

await test('both participants can be recorded and a non-admin cannot read incidents', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await Promise.allSettled([
    customerSend(customer, chat.id, 'my email is one@example.com'),
    providerSend(provider, chat.id, 'call 9876543210 now'),
  ]);
  await settleModerationAlerts();
  const incident = await ModerationIncident.findOne({ conversationId: chat.id }).lean();
  assert.ok(incident);
  const events = await LeakageLog.find({ incidentId: incident._id }).lean();
  assert.ok(events.length >= 1);
  const denied = await api(`/api/admin/moderation-incidents/${incident._id}`, { token: signAccessToken(customer) });
  assert.equal(denied.status, 403);
  const viewed = await api(`/api/admin/moderation-incidents/${incident._id}`, { token: adminToken });
  assert.equal(viewed.status, 200);
  assert.equal(viewed.text.includes('one@example.com'), false);
  assert.equal(viewed.text.includes('9876543210'), false);
  const audit = await AdminAuditLog.findOne({ action: 'moderation.evidence_view', targetId: String(incident._id) }).lean();
  assert.ok(audit);
  await finalizeIncident(incident._id);
  const again = await finalizeIncident(incident._id);
  assert.equal(again.skipped, true);
});

await test('ordinary documentation links are still delivered', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const saved = await customerSend(customer, chat.id, 'Docs at https://example.com/guide');
  assert.equal(saved.message.content.includes('https://example.com'), false);
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, false);
});

await test('stub transport does not call Resend', async () => {
  let called = 0;
  const fake = {
    emails: {
      send() {
        called += 1;
        return Promise.resolve({ data: { id: 'live' } });
      },
    },
  };
  const result = await sendWithResendClient(fake, { to: ['person@example.com'] }, {});
  assert.equal(called, 0);
  assert.equal(result.error.name, 'live_email_blocked');
  assert.equal(liveEmailAttemptCount(), 0);
});

await test('both accounts persist a temporary hold before a high-confidence outcome', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const before = moderationSends.length;
  await assert.rejects(() => providerSend(provider, chat.id, 'Call 9123456789'));
  await settleModerationAlerts();
  const holdAudit = await AdminAuditLog.findOne({
    action: 'moderation.temporary_hold',
    targetId: String(provider._id),
  }).lean();
  const blockAudit = await AdminAuditLog.findOne({
    action: 'moderation.permanent_block',
    targetId: String(provider._id),
  }).lean();
  assert.ok(holdAudit);
  assert.ok(blockAudit);
  assert.equal(holdAudit.currentState.moderationStatus, 'temporary_hold');
  assert.ok(new Date(holdAudit.createdAt).getTime() <= new Date(blockAudit.createdAt).getTime());
  assert.equal((await User.findById(provider._id)).moderationStatus, 'permanent_block');
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  const incident = await ModerationIncident.findOne({ conversationId: chat.id }).lean();
  const actions = incident.decisionLog.map((entry) => entry.action);
  assert.ok(actions.indexOf('temporary_hold') !== -1);
  assert.ok(actions.indexOf('temporary_hold') < actions.indexOf('permanent_block'));
  assert.ok(actions.includes('hold_released'));
  const providerMail = moderationSends.slice(before).filter((item) => item.to?.[0] === provider.email);
  const customerMail = moderationSends.slice(before).filter((item) => item.to?.[0] === customer.email);
  assert.match(providerMail[0].subject, /temporarily restricted/i);
  assert.ok(providerMail.findIndex((item) => /permanently blocked/i.test(item.subject)) > 0);
  assert.match(customerMail[0].subject, /temporarily restricted/i);
  assert.ok(customerMail.findIndex((item) => /restriction has ended/i.test(item.subject)) > 0);
});

await test('request then share records both events and sanctions only the sharer', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await assert.rejects(() => customerSend(customer, chat.id, 'please send me your number'));
  assert.equal((await User.findById(provider._id)).moderationStatus, 'active');
  await assert.rejects(() => providerSend(provider, chat.id, 'Call 9234567890'));
  await settleModerationAlerts();
  assert.equal((await User.findById(provider._id)).isBanned, true);
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await User.findById(customer._id)).moderationStatus, 'temporary_hold');
  const incident = await ModerationIncident.findOne({ conversationId: chat.id }).lean();
  const events = await LeakageLog.find({ incidentId: incident._id }).lean();
  assert.equal(events.length, 2);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
});

await test('provider request then customer share sanctions only the sharer', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await assert.rejects(() => providerSend(provider, chat.id, 'what is your phone'));
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  await assert.rejects(() => customerSend(customer, chat.id, 'mail me at sharer@example.com'));
  await settleModerationAlerts();
  assert.equal((await User.findById(customer._id)).isBanned, true);
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.equal((await User.findById(provider._id)).moderationStatus, 'temporary_hold');
  const incident = await ModerationIncident.findOne({ conversationId: chat.id }).lean();
  assert.equal(await LeakageLog.countDocuments({ incidentId: incident._id }), 2);
});

await test('two workers cannot both finalize and a lease can be retried', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const incident = await ModerationIncident.create({
    conversationId: chat.id,
    customerId: customer._id,
    providerId: provider._id,
    initiatorId: customer._id,
    status: 'open',
    resolveAt: new Date(Date.now() - 1000),
    holdNoticesQueued: true,
  });
  await User.updateOne({ _id: customer._id }, { $set: { moderationStatus: 'temporary_hold', moderationHoldIncidentIds: [incident._id] } });
  await User.updateOne({ _id: provider._id }, { $set: { moderationStatus: 'temporary_hold', moderationHoldIncidentIds: [incident._id] } });
  const [first, second] = await Promise.all([
    finalizeIncident(incident._id),
    finalizeIncident(incident._id),
  ]);
  assert.equal([first, second].filter((item) => item.skipped).length >= 1, true);
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.notEqual((await ModerationIncident.findById(incident._id)).status, 'open');

  const leased = await ModerationIncident.create({
    conversationId: (await openChat(await makeUser('customer'), await makeUser('provider'))).id,
    customerId: customer._id,
    providerId: provider._id,
    initiatorId: customer._id,
    status: 'open',
    resolveAt: new Date(Date.now() - 1000),
    holdNoticesQueued: true,
    leaseUntil: new Date(Date.now() + 120_000),
    leaseToken: 'busy',
  });
  assert.equal((await finalizeIncident(leased._id)).skipped, true);
  await ModerationIncident.updateOne({ _id: leased._id }, { $set: { leaseUntil: new Date(Date.now() - 1000) } });
  assert.equal((await finalizeIncident(leased._id)).skipped, false);
});

await test('startup recovery finishes a hold that was saved before assessment', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const incident = await ModerationIncident.create({
    conversationId: chat.id,
    customerId: customer._id,
    providerId: provider._id,
    initiatorId: provider._id,
    status: 'open',
    resolveAt: new Date(Date.now() + 60_000),
    holdNoticesQueued: false,
  });
  await User.updateOne({ _id: customer._id }, { $set: { moderationStatus: 'temporary_hold', moderationHoldIncidentIds: [incident._id] } });
  await User.updateOne({ _id: provider._id }, { $set: { moderationStatus: 'temporary_hold', moderationHoldIncidentIds: [incident._id] } });
  await Conversation.updateOne({ _id: chat.id }, { $set: { isBlocked: true } });
  await LeakageLog.create({
    conversationId: chat.id,
    senderId: provider._id,
    detectedType: 'phone',
    reasonCode: 'PHONE_NUMBER',
    content: '',
    maskedContent: '**********',
    action: 'blocked',
    deliveryBlocked: true,
    incidentId: incident._id,
    violationType: 'contact_share',
    ruleId: 'phone_share',
    confidence: 'high',
    actorRole: 'provider',
    eventKey: `restart${String(incident._id)}`,
  });
  await resolveDueIncidents();
  await settleModerationAlerts();
  assert.equal((await User.findById(provider._id)).moderationStatus, 'permanent_block');
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
  const kinds = (await ModerationAlert.find({ incidentId: incident._id, recipientId: provider._id }).sort({ createdAt: 1 }).lean()).map((item) => item.kind);
  assert.ok(kinds.indexOf('hold') !== -1);
  assert.ok(kinds.indexOf('hold') < kinds.indexOf('final_block'));
});

await test('a failed account write stays pending and the other participant is unchanged', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const original = User.findOneAndUpdate;
  let failedWrite = false;
  User.findOneAndUpdate = function (filter, update, options) {
    if (!failedWrite && update?.$set?.moderationStatus === 'permanent_block' && String(filter._id) === String(provider._id)) {
      failedWrite = true;
      return Promise.reject(new Error('forced account write failure'));
    }
    return original.apply(this, arguments);
  };
  try {
    await assert.rejects(() => providerSend(provider, chat.id, 'Call 9345678901'));
  } finally {
    User.findOneAndUpdate = original;
  }
  assert.equal(failedWrite, true);
  assert.equal((await User.findById(provider._id)).moderationStatus, 'temporary_hold');
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.equal((await User.findById(customer._id)).isBanned, false);
  const incident = await ModerationIncident.findOne({ conversationId: chat.id });
  assert.equal(incident.status, 'pending_sanctions');
  await finalizeIncident(incident._id);
  await settleModerationAlerts();
  assert.equal((await User.findById(provider._id)).moderationStatus, 'permanent_block');
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
});

await test('uncertain membership blocks the chat and does not sanction either user', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await User.updateOne({ _id: provider._id }, { $set: { role: 'customer' } });
  await assert.rejects(() => customerSend(customer, chat.id, 'Call 9456789012'));
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal((await User.findById(customer._id)).isBanned, false);
  assert.equal((await User.findById(provider._id)).isBanned, false);
  assert.equal((await User.findById(customer._id)).moderationStatus, 'active');
  assert.equal((await User.findById(provider._id)).moderationStatus, 'active');
  const incident = await ModerationIncident.findOne({ conversationId: chat.id }).lean();
  assert.equal(incident.status, 'exception');
  assert.match(incident.exceptionReason, /not one customer and one provider/);
  assert.equal(await LeakageLog.countDocuments({ incidentId: incident._id }), 1);
  assert.equal((await Conversation.findById(chat.id)).isBlocked, true);
});

await test('a held socket on this process does not receive a later conversation event', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await User.updateOne({ _id: customer._id }, { $set: { moderationStatus: 'temporary_hold' } });
  const heldSocket = {
    id: 'held-reader',
    userId: String(customer._id),
    events: [],
    disconnects: 0,
    emit(name) {
      this.events.push(name);
    },
    disconnect() {
      this.disconnects += 1;
    },
  };
  const openSocket = {
    id: 'open-reader',
    userId: String(provider._id),
    events: [],
    disconnects: 0,
    emit(name) {
      this.events.push(name);
    },
    disconnect() {
      this.disconnects += 1;
    },
  };
  io.sockets.adapter = { rooms: new Map([[String(chat.id), new Set(['held-reader', 'open-reader'])]]) };
  sockets.set('held-reader', heldSocket);
  sockets.set('open-reader', openSocket);
  assert.equal(getIo(), io);
  try {
    emitToConversation(chat.id, 'new_message', { id: 'hidden' });
    for (let attempt = 0; attempt < 20 && (heldSocket.disconnects === 0 || openSocket.events.length === 0); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    assert.equal(heldSocket.events.includes('new_message'), false);
    assert.ok(heldSocket.disconnects >= 1);
    assert.equal(openSocket.events.includes('new_message'), true);
    assert.equal(openSocket.disconnects, 0);
  } finally {
    delete io.sockets.adapter;
    sockets.delete('held-reader');
    sockets.delete('open-reader');
  }
});

await test('the same phone over http and socket creates one event', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const content = 'Call 9567890123';
  const handlers = {};
  const socket = {
    handshake: { auth: { token: signAccessToken(provider) }, headers: {} },
    userId: String(provider._id),
    events: [],
    on(event, fn) {
      handlers[event] = fn;
    },
    emit() {},
    join() {},
    disconnect() {},
  };
  await new Promise((resolve, reject) => {
    io.auth(socket, (error) => (error ? reject(error) : resolve()));
  });
  sockets.set('dup-provider', socket);
  io.connection(socket);
  await Promise.allSettled([
    providerSend(provider, chat.id, content),
    new Promise((resolve) => handlers.send_message({ conversationId: chat.id, type: 'text', content }, resolve)),
  ]);
  await settleModerationAlerts();
  assert.equal(await LeakageLog.countDocuments({ conversationId: chat.id, ruleId: 'phone_share' }), 1);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 0);
  assert.equal((await User.findById(customer._id)).isBanned, false);
});

await test('an existing permanent block survives the other participant restoration', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider', { name: 'Already blocked' });
  const chat = await openChat(customer, provider);
  await User.updateOne(
    { _id: provider._id },
    { $set: { moderationStatus: 'permanent_block', isBanned: true, bannedReason: 'Earlier block' } },
  );
  await assert.rejects(() => customerSend(customer, chat.id, 'mail me at later@example.com'));
  await settleModerationAlerts();
  const freshProvider = await User.findById(provider._id).lean();
  assert.equal(freshProvider.moderationStatus, 'permanent_block');
  assert.equal(freshProvider.isBanned, true);
  assert.equal(freshProvider.bannedReason, 'Earlier block');
  assert.equal((await User.findById(customer._id)).moderationStatus, 'permanent_block');
});

await test('an idle socket on a second registry is disconnected from the database', async () => {
  const customer = await makeUser('customer');
  const otherIo = { sockets: { sockets: new Map() } };
  const idle = {
    userId: String(customer._id),
    disconnects: 0,
    disconnect() {
      this.disconnects += 1;
    },
  };
  otherIo.sockets.sockets.set('idle-b', idle);
  await User.updateOne({ _id: customer._id }, { $set: { moderationStatus: 'temporary_hold' } });
  assert.equal(disconnectUserSockets(customer._id), 0);
  assert.equal(await recheckConnectedSockets(otherIo), 1);
  assert.ok(idle.disconnects >= 1);
  otherIo.sockets.sockets.delete('idle-b');
  const active = {
    userId: String((await makeUser('provider'))._id),
    disconnects: 0,
    disconnect() {
      this.disconnects += 1;
    },
  };
  otherIo.sockets.sockets.set('idle-ok', active);
  assert.equal(await recheckConnectedSockets(otherIo), 0);
  assert.equal(active.disconnects, 0);
});

await test('a connected socket cannot join, type, or send after a hold', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const handlers = {};
  const socket = {
    handshake: { auth: { token: signAccessToken(customer) }, headers: {} },
    events: [],
    disconnects: 0,
    on(event, fn) {
      handlers[event] = fn;
    },
    emit(event, payload) {
      this.events.push({ event, payload });
    },
    join() {},
    disconnect() {
      this.disconnects += 1;
    },
  };
  await new Promise((resolve, reject) => {
    io.auth(socket, (error) => (error ? reject(error) : resolve()));
  });
  sockets.set('held-actions', socket);
  io.connection(socket);
  await User.updateOne({ _id: customer._id }, { $set: { moderationStatus: 'temporary_hold' } });
  await handlers.join_conversation(chat.id);
  await handlers.typing({ conversationId: chat.id, isTyping: true });
  const ack = await new Promise((resolve) => {
    handlers.send_message({ conversationId: chat.id, type: 'text', content: 'hello after hold' }, resolve);
  });
  assert.equal(ack.ok, false);
  assert.equal(ack.accountHeld, true);
  assert.equal(await Message.countDocuments({ conversationId: chat.id, content: 'hello after hold' }), 0);
  assert.ok(socket.disconnects >= 1);
  const reconnect = {
    handshake: { auth: { token: signAccessToken(customer) }, headers: {} },
  };
  const authError = await new Promise((resolve) => {
    io.auth(reconnect, (error) => resolve(error));
  });
  assert.ok(authError);
});

await test('admin evidence links use a trusted origin and fail closed', async () => {
  const id = '507f1f77bcf86cd799439011';
  assert.equal(buildAdminViolationUrl(id, ''), null);
  assert.equal(buildAdminViolationUrl(id, 'not a url'), null);
  assert.equal(buildAdminViolationUrl(id, 'javascript:alert(1)'), null);
  assert.equal(buildAdminViolationUrl(id, 'https://admin.example/violations?token=secret'), null);
  assert.equal(buildAdminViolationUrl(id, 'https://user:pass@admin.example/'), null);
  assert.equal(buildAdminViolationUrl('phone-9876543210', 'https://admin.example/'), null);
  assert.equal(buildAdminViolationUrl(id, 'https://admin.example/'), `https://admin.example/violations/${id}`);
  const missing = validateEnvironment({ ...process.env, ADMIN_APP_URL: '' });
  assert.equal(missing.success, true);
  const malformed = validateEnvironment({ ...process.env, ADMIN_APP_URL: 'https://admin.example/violations?token=secret' });
  assert.equal(malformed.success, false);
  const productionHttp = validateEnvironment({
    ...process.env,
    NODE_ENV: 'production',
    ADMIN_APP_URL: 'http://admin.example/',
  });
  assert.equal(productionHttp.success, false);
  assert.equal(productionHttp.error.issues.some((issue) => issue.path.join('.') === 'ADMIN_APP_URL'), true);
});

await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
await disconnectDb();
await memory.stop();
assert.equal(liveEmailAttemptCount(), 0);

if (failed > 0) {
  console.error(`${failed} moderation test(s) failed`);
  process.exit(1);
}

console.log('moderation tests passed');
