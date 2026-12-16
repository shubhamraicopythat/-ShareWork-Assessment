import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5055';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTFIRSTCONTACT';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretfirstcontact';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_first_contact';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();
const { assertIsolatedTestEnvironment, liveEmailAttemptCount } = await import(
  '../../src/services/email/liveTransport.js'
);
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { packagesForCategory } = await import('../../src/constants/gigPackages.js');
const Conversation = (await import('../../src/models/Conversation.js')).default;
const FirstContactEmail = (await import('../../src/models/FirstContactEmail.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { handleSendMessage } = await import('../../src/sockets/chat.socket.js');
const { createAgreement, createConversation, sendMessage } = await import('../../src/services/conversation.service.js');
const {
  IDEMPOTENCY_WINDOW_MS,
  recoverFirstContactEmails,
  settleFirstContactJobs,
} = await import('../../src/services/firstContactEmail.service.js');
const { validateEnvironment } = await import('../../src/config/env.js');
const {
  FIRST_CONTACT_COPY,
  buildConversationUrl,
  sendOtpEmail,
  setFirstContactTransportForTests,
} = await import('../../src/services/mail.service.js');
const { readFileSync } = await import('node:fs');

const sends = [];
setFirstContactTransportForTests(async (payload, options) => {
  sends.push({ payload, options });
  return { data: { id: `email_${sends.length}` }, error: null };
});

let seq = 0;
const nextPhone = () => `9${String(++seq).padStart(9, '0')}`;

const makeUser = (role) =>
  User.create({
    name: role === 'customer' ? `Customer ${seq + 1}` : `Provider ${seq + 1}`,
    email: `${role}-${seq + 1}-${Date.now()}@sharework.test`,
    phone: nextPhone(),
    passwordHash: 'hash',
    role,
    isVerified: true,
  });

const makeGig = (providerId, category) => {
  const fixedPrice = packagesForCategory(category)['Fixed price'];
  return Gig.create({
    providerId,
    title: `${category} gig`,
    category,
    description: `Deterministic ${category} gig for the first-contact test.`,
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

const openChat = async (customer, provider, gig) => {
  const result = await createConversation(
    { id: String(customer._id), role: 'customer' },
    { providerId: String(provider._id), ...(gig ? { gigId: String(gig._id) } : {}) },
  );
  return result.conversation;
};

const customerSend = (customer, conversationId, content) =>
  sendMessage(String(customer._id), conversationId, { type: 'text', content });

const providerSend = (provider, conversationId, content) =>
  sendMessage(String(provider._id), conversationId, { type: 'text', content });

const claimsFor = (customer, provider) =>
  FirstContactEmail.find({ customerId: customer._id, providerId: provider._id }).lean();

let failed = 0;
const test = async (name, fn) => {
  const before = sends.length;
  try {
    await fn(before);
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || 'failed');
  }
};

await connectDb();
await FirstContactEmail.init();

await test('conversation url has no token', async () => {
  const id = '507f1f77bcf86cd799439011';
  const url = new URL(buildConversationUrl(id));
  assert.equal(
    buildConversationUrl(id),
    `https://sharework-customer-provider.vercel.app/?conversation=${id}`,
  );
  assert.equal(url.origin, 'https://sharework-customer-provider.vercel.app');
  assert.equal(url.pathname, '/');
  assert.equal(url.searchParams.get('conversation'), id);
  assert.equal(url.searchParams.has('token'), false);
  assert.equal([...url.searchParams.keys()].join(','), 'conversation');
  assert.throws(() => buildConversationUrl('not-an-id'));
});

await test('reuse oldest conversation and keep its gig for agreements', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const website = await makeGig(provider._id, 'Website Development');
  const app = await makeGig(provider._id, 'Mobile App Development');
  const first = await openChat(customer, provider, website);
  const second = await openChat(customer, provider, app);
  assert.equal(second.id, first.id);
  assert.equal(second.gigId, String(website._id));
  const count = await Conversation.countDocuments({
    participants: { $all: [customer._id, provider._id], $size: 2 },
  });
  assert.equal(count, 1);

  await assert.rejects(() =>
    createAgreement(
      { id: String(provider._id), role: 'provider' },
      first.id,
      {
        title: 'App build deal',
        scope: 'Build the mobile app with the agreed screens.',
        deliverables: ['App binary'],
        fixedPrice: packagesForCategory('Mobile App Development')['Fixed price'],
        timelineDays: 7,
        revisions: 1,
      },
    ),
  );

  const agreed = await createAgreement(
    { id: String(provider._id), role: 'provider' },
    first.id,
    {
      title: 'Website build deal',
      scope: 'Build the marketing website with the agreed pages.',
      deliverables: ['Homepage'],
      fixedPrice: packagesForCategory('Website Development')['Fixed price'],
      timelineDays: 7,
      revisions: 1,
    },
  );
  assert.equal(agreed.message.type, 'system_agreement');
  assert.equal(sends.length, 0);
  assert.equal((await claimsFor(customer, provider)).length, 0);
});

await test('first customer message sends one generic email', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  assert.equal(sends.length, 0);
  const before = sends.length;
  const sent = await customerSend(customer, chat.id, 'Hello, I want to start');
  await settleFirstContactJobs();
  assert.equal(sent.message.content, 'Hello, I want to start');
  assert.equal(sends.length, before + 1);
  const mail = sends.at(-1);
  assert.deepEqual(mail.payload.to, [provider.email]);
  assert.equal(mail.payload.subject, FIRST_CONTACT_COPY.subject);
  assert.equal(mail.payload.text.includes(FIRST_CONTACT_COPY.body), true);
  assert.equal(mail.payload.text.includes(FIRST_CONTACT_COPY.cta), true);
  assert.equal(mail.payload.text.includes(FIRST_CONTACT_COPY.footer), true);
  assert.equal(mail.payload.html.includes(customer.name), false);
  assert.equal(mail.payload.html.includes(provider.name), false);
  assert.equal(mail.payload.text.includes('Hello, I want to start'), false);
  assert.equal(mail.options.idempotencyKey, `first-contact:${customer._id}:${provider._id}`);
  assert.equal(new URL(mail.payload.html.match(/href="([^"]+)"/)[1]).searchParams.has('token'), false);
  const [claim] = await claimsFor(customer, provider);
  assert.equal(claim.status, 'sent');
  assert.equal(claim.providerMessageId, `email_${sends.length}`);
});

await test('later customer messages and provider replies do not send again', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await customerSend(customer, chat.id, 'First note from customer');
  await settleFirstContactJobs();
  const afterFirst = sends.length;
  await customerSend(customer, chat.id, 'Second note from customer');
  await providerSend(provider, chat.id, 'Provider reply is here now');
  await settleFirstContactJobs();
  assert.equal(sends.length, afterFirst);
  assert.equal((await claimsFor(customer, provider)).length, 1);
});

await test('provider reply before the customer does not notify', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const before = sends.length;
  await providerSend(provider, chat.id, 'Hello from the provider side');
  await settleFirstContactJobs();
  assert.equal(sends.length, before);
  await customerSend(customer, chat.id, 'Customer writes after that');
  await settleFirstContactJobs();
  assert.equal(sends.length, before + 1);
});

await test('masked save notifies and blocked save does not', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  const before = sends.length;
  const masked = await customerSend(customer, chat.id, 'See https://example.com/info today');
  await settleFirstContactJobs();
  assert.equal(masked.message.isMasked, true);
  assert.equal(masked.message.content.includes('https://example.com'), false);
  assert.equal(sends.length, before + 1);
  assert.equal(sends.at(-1).payload.text.includes('example.com'), false);

  const blockedCustomer = await makeUser('customer');
  const blockedProvider = await makeUser('provider');
  const blockedChat = await openChat(blockedCustomer, blockedProvider);
  await assert.rejects(() => customerSend(blockedCustomer, blockedChat.id, 'Email me at person@gmail.com'));
  await settleFirstContactJobs();
  const stored = await Message.countDocuments({ conversationId: blockedChat.id });
  assert.equal(stored, 0);
  assert.equal((await claimsFor(blockedCustomer, blockedProvider)).length, 0);
});

await test('socket and http share the same rule', async () => {
  const httpCustomer = await makeUser('customer');
  const httpProvider = await makeUser('provider');
  const httpChat = await openChat(httpCustomer, httpProvider);
  await customerSend(httpCustomer, httpChat.id, 'Sent over http');
  await settleFirstContactJobs();

  const socketCustomer = await makeUser('customer');
  const socketProvider = await makeUser('provider');
  const socketChat = await openChat(socketCustomer, socketProvider);
  await handleSendMessage(
    { userId: String(socketCustomer._id) },
    { conversationId: socketChat.id, type: 'text', content: 'Sent over socket' },
  );
  await settleFirstContactJobs();

  assert.equal((await claimsFor(httpCustomer, httpProvider)).length, 1);
  assert.equal((await claimsFor(socketCustomer, socketProvider)).length, 1);
  assert.equal(sends.filter((item) => item.payload.to[0] === httpProvider.email).length, 1);
  assert.equal(sends.filter((item) => item.payload.to[0] === socketProvider.email).length, 1);
});

await test('concurrent first messages create one claim', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  await Promise.all([
    customerSend(customer, chat.id, 'Race message alpha'),
    customerSend(customer, chat.id, 'Race message beta'),
  ]);
  await settleFirstContactJobs();
  const claims = await claimsFor(customer, provider);
  assert.equal(claims.length, 1);
  assert.equal(claims[0].status, 'sent');
  assert.equal(sends.filter((item) => item.payload.to[0] === provider.email).length, 1);
  assert.equal(await Message.countDocuments({ conversationId: chat.id, senderId: customer._id }), 2);
});

await test('historical customer message suppresses a retroactive email', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const older = await Conversation.create({
    participants: [customer._id, provider._id],
    lastMessageAt: new Date(Date.now() - 86_400_000),
  });
  const newer = await Conversation.create({
    participants: [customer._id, provider._id],
    lastMessageAt: new Date(),
  });
  await Message.create({
    conversationId: older._id,
    senderId: customer._id,
    type: 'text',
    content: 'Message from before this deploy',
    createdAt: new Date(Date.now() - 86_400_000),
  });
  await customerSend(customer, String(newer._id), 'New message after deploy');
  await settleFirstContactJobs();
  assert.equal((await claimsFor(customer, provider)).length, 0);
  assert.equal(sends.filter((item) => item.payload.to[0] === provider.email).length, 0);
  assert.equal(await Conversation.countDocuments({ _id: { $in: [older._id, newer._id] } }), 2);
});

await test('resend rejection and timeout keep the message', async () => {
  setFirstContactTransportForTests(async () => ({ data: null, error: { name: 'rejected' } }));
  const rejectedCustomer = await makeUser('customer');
  const rejectedProvider = await makeUser('provider');
  const rejectedChat = await openChat(rejectedCustomer, rejectedProvider);
  const rejected = await customerSend(rejectedCustomer, rejectedChat.id, 'Please save this note');
  await settleFirstContactJobs();
  assert.ok(rejected.message.id);
  const [rejectedClaim] = await claimsFor(rejectedCustomer, rejectedProvider);
  assert.equal(rejectedClaim.status, 'failed');

  setFirstContactTransportForTests(async () => {
    throw new Error('timeout');
  });
  const timedCustomer = await makeUser('customer');
  const timedProvider = await makeUser('provider');
  const timedChat = await openChat(timedCustomer, timedProvider);
  const timed = await customerSend(timedCustomer, timedChat.id, 'Please save this too');
  await settleFirstContactJobs();
  assert.ok(timed.message.id);
  const [timedClaim] = await claimsFor(timedCustomer, timedProvider);
  assert.equal(timedClaim.status, 'unknown');
  setFirstContactTransportForTests(async (payload, options) => {
    sends.push({ payload, options });
    return { data: { id: `email_${sends.length}` }, error: null };
  });
});

await test('retry uses the same key and stops after the retention window', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await Conversation.create({ participants: [customer._id, provider._id] });
  const message = await Message.create({
    conversationId: chat._id,
    senderId: customer._id,
    type: 'text',
    content: 'Saved before a failed notify',
  });
  const key = `first-contact:${customer._id}:${provider._id}`;
  await FirstContactEmail.create({
    customerId: customer._id,
    providerId: provider._id,
    conversationId: chat._id,
    messageId: message._id,
    status: 'failed',
    idempotencyKey: key,
    attemptCount: 1,
    claimedAt: new Date(),
    lockedUntil: new Date(Date.now() - 60_000),
    recoveryClosed: false,
  });
  const before = sends.filter((item) => item.payload.to[0] === provider.email).length;
  await recoverFirstContactEmails(new Date());
  const retriedSends = sends.filter((item) => item.payload.to[0] === provider.email);
  assert.equal(retriedSends.length, before + 1);
  assert.equal(retriedSends.at(-1).options.idempotencyKey, key);
  const retried = await FirstContactEmail.findOne({ customerId: customer._id }).lean();
  assert.equal(retried.status, 'sent');
  assert.equal(retried.attemptCount, 2);

  const expiredCustomer = await makeUser('customer');
  const expiredProvider = await makeUser('provider');
  const expiredChat = await Conversation.create({ participants: [expiredCustomer._id, expiredProvider._id] });
  const expiredMessage = await Message.create({
    conversationId: expiredChat._id,
    senderId: expiredCustomer._id,
    type: 'text',
    content: 'Old unknown send',
  });
  await FirstContactEmail.create({
    customerId: expiredCustomer._id,
    providerId: expiredProvider._id,
    conversationId: expiredChat._id,
    messageId: expiredMessage._id,
    status: 'unknown',
    idempotencyKey: `first-contact:${expiredCustomer._id}:${expiredProvider._id}`,
    attemptCount: 1,
    claimedAt: new Date(Date.now() - IDEMPOTENCY_WINDOW_MS - 60_000),
    lockedUntil: new Date(Date.now() - 60_000),
    recoveryClosed: false,
  });
  const beforeExpired = sends.filter((item) => item.payload.to[0] === expiredProvider.email).length;
  await recoverFirstContactEmails(new Date());
  const expiredSends = sends.filter((item) => item.payload.to[0] === expiredProvider.email);
  assert.equal(expiredSends.length, beforeExpired);
  const expired = await FirstContactEmail.findOne({ customerId: expiredCustomer._id }).lean();
  assert.equal(expired.recoveryClosed, true);
  assert.equal(expired.status, 'unknown');
});

await test('startup recovery sends a pending claim once', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await Conversation.create({ participants: [customer._id, provider._id] });
  const message = await Message.create({
    conversationId: chat._id,
    senderId: customer._id,
    type: 'text',
    content: 'Pending after a restart',
  });
  await FirstContactEmail.create({
    customerId: customer._id,
    providerId: provider._id,
    conversationId: chat._id,
    messageId: message._id,
    status: 'pending',
    idempotencyKey: `first-contact:${customer._id}:${provider._id}`,
    attemptCount: 0,
    claimedAt: new Date(),
    lockedUntil: null,
    recoveryClosed: false,
  });
  const before = sends.length;
  await recoverFirstContactEmails(new Date());
  assert.equal(sends.length, before + 1);
  const claim = await FirstContactEmail.findOne({ customerId: customer._id }).lean();
  assert.equal(claim.status, 'sent');
  await recoverFirstContactEmails(new Date());
  assert.equal(sends.length, before + 1);
});

await test('production requires https client url and sender', async () => {
  const prod = {
    ...process.env,
    NODE_ENV: 'production',
    CLIENT_URL: 'http://localhost:3000',
    RESEND_FROM: '',
  };
  const result = validateEnvironment(prod);
  assert.equal(result.success, false);
  const paths = result.error.issues.map((issue) => issue.path.join('.'));
  assert.equal(paths.includes('CLIENT_URL'), true);
  assert.equal(paths.includes('RESEND_FROM'), true);
});

await test('otp and unrelated services do not use first-contact mail', async () => {
  const before = sends.length;
  const otp = await sendOtpEmail('person@example.com');
  assert.equal(otp.skipped, true);
  assert.equal(sends.length, before);
  const files = [
    'src/services/auth.service.js',
    'src/services/escrow.service.js',
    'src/services/payment.service.js',
    'src/services/project.service.js',
  ];
  for (const rel of files) {
    const text = readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
    assert.equal(text.includes('scheduleFirstContactEmail'), false);
    assert.equal(text.includes('FirstContactEmail'), false);
  }
});

assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('all first-contact tests passed');
