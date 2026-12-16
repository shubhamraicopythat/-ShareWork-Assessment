import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5056';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTRESUMEDCONV';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretresumedconv';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_resumed_conversation';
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
const Message = (await import('../../src/models/Message.js')).default;
const ResumedConversationEmail = (await import('../../src/models/ResumedConversationEmail.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { handleJoinConversation, handleSendMessage } = await import('../../src/sockets/chat.socket.js');
const {
  createAgreement,
  createConversation,
  listMessages,
  sendMessage,
} = await import('../../src/services/conversation.service.js');
const { settleFirstContactJobs } = await import('../../src/services/firstContactEmail.service.js');
const {
  RESUMED_IDEMPOTENCY_WINDOW_MS,
  RESUMED_INACTIVITY_MS,
  isResumedInactivity,
  processResumedConversation,
  recoverResumedConversationEmails,
  replayRecentResumedMessages,
  resumedIdempotencyKey,
  settleResumedConversationJobs,
} = await import('../../src/services/resumedConversationEmail.service.js');
const {
  FIRST_CONTACT_COPY,
  RESUMED_CONVERSATION_COPY,
  buildConversationUrl,
  sendOtpEmail,
  setFirstContactTransportForTests,
  setResumedConversationTransportForTests,
} = await import('../../src/services/mail.service.js');

const MINUTE = 60 * 1000;
const firstContactSends = [];
const resumedSends = [];

const recordFirstContact = async (payload, options) => {
  firstContactSends.push({ payload, options });
  return { data: { id: `first_${firstContactSends.length}` }, error: null };
};

const recordResumed = async (payload, options) => {
  resumedSends.push({ payload, options });
  return { data: { id: `resumed_${resumedSends.length}` }, error: null };
};

setFirstContactTransportForTests(recordFirstContact);
setResumedConversationTransportForTests(recordResumed);

let seq = 0;
const nextPhone = () => `8${String(++seq).padStart(9, '0')}`;

const makeUser = (role) =>
  User.create({
    name: role === 'customer' ? `Customer ${seq + 1}` : `Provider ${seq + 1}`,
    email: `${role}-${seq + 1}-${Date.now()}@sharework.test`,
    phone: nextPhone(),
    passwordHash: 'hash',
    role,
    isVerified: true,
  });

const openChat = async (customer, provider) => {
  const result = await createConversation(
    { id: String(customer._id), role: 'customer' },
    { providerId: String(provider._id) },
  );
  return result.conversation;
};

const freshPair = async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);
  return { customer, provider, chat };
};

const settle = () => Promise.all([settleFirstContactJobs(), settleResumedConversationJobs()]);

const customerSend = (customer, conversationId, content) =>
  sendMessage(String(customer._id), conversationId, { type: 'text', content });

const providerSend = (provider, conversationId, content) =>
  sendMessage(String(provider._id), conversationId, { type: 'text', content });

const stamp = (id, date) =>
  Message.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(String(id)) },
    { $set: { createdAt: date } },
  );

const backdate = (id, msAgo) => stamp(id, new Date(Date.now() - msAgo));

const resumedFor = (conversationId) =>
  ResumedConversationEmail.find({ conversationId }).sort({ claimedAt: 1 }).lean();

const hrefOf = (mail) => mail.payload.html.match(/href="([^"]+)"/)[1];

const assertGenericResumed = (mail, recipientEmail, conversationId, forbidden) => {
  assert.deepEqual(mail.payload.to, [recipientEmail]);
  assert.equal(mail.payload.subject, RESUMED_CONVERSATION_COPY.subject);
  assert.equal(mail.payload.text.includes(RESUMED_CONVERSATION_COPY.body), true);
  assert.equal(mail.payload.text.includes(RESUMED_CONVERSATION_COPY.cta), true);
  assert.equal(mail.payload.text.includes(RESUMED_CONVERSATION_COPY.footer), true);
  assert.equal(mail.payload.text.includes(FIRST_CONTACT_COPY.body), false);
  const url = new URL(hrefOf(mail));
  assert.equal(url.toString(), buildConversationUrl(conversationId));
  assert.equal(url.searchParams.get('conversation'), String(conversationId));
  assert.equal(url.searchParams.has('token'), false);
  assert.equal([...url.searchParams.keys()].join(','), 'conversation');
  for (const secret of forbidden) {
    assert.equal(mail.payload.text.includes(secret), false);
    assert.equal(mail.payload.html.includes(secret), false);
    assert.equal(mail.options.idempotencyKey.includes(secret), false);
  }
};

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

await connectDb();
await FirstContactEmail.init();
await ResumedConversationEmail.init();

await test('boundary is thirty minutes inclusive', async () => {
  assert.equal(
    buildConversationUrl('507f1f77bcf86cd799439011'),
    'https://sharework-customer-provider.vercel.app/?conversation=507f1f77bcf86cd799439011',
  );
  const start = new Date('2026-04-01T00:00:00.000Z');
  assert.equal(isResumedInactivity(start, new Date(start.getTime() + 29 * MINUTE)), false);
  assert.equal(isResumedInactivity(start, new Date(start.getTime() + RESUMED_INACTIVITY_MS - 1)), false);
  assert.equal(isResumedInactivity(start, new Date(start.getTime() + RESUMED_INACTIVITY_MS)), true);
  assert.equal(isResumedInactivity(start, new Date(start.getTime() + RESUMED_INACTIVITY_MS + 1)), true);
  assert.equal(RESUMED_INACTIVITY_MS, 30 * MINUTE);
});

await test('first customer message sends first-contact only', async () => {
  const { customer, provider, chat } = await freshPair();
  const beforeFirst = firstContactSends.length;
  const beforeResumed = resumedSends.length;
  const sent = await customerSend(customer, chat.id, 'Hello, I want to start');
  await settle();
  assert.equal(sent.message.content, 'Hello, I want to start');
  assert.equal(firstContactSends.length, beforeFirst + 1);
  assert.equal(resumedSends.length, beforeResumed);
  const mail = firstContactSends.at(-1);
  assert.deepEqual(mail.payload.to, [provider.email]);
  assert.equal(mail.payload.subject, FIRST_CONTACT_COPY.subject);
  assert.equal(mail.payload.text.includes(FIRST_CONTACT_COPY.body), true);
  assert.equal(mail.options.idempotencyKey, `first-contact:${customer._id}:${provider._id}`);
  const claims = await FirstContactEmail.find({ customerId: customer._id, providerId: provider._id }).lean();
  assert.equal(claims.length, 1);
  assert.equal(claims[0].status, 'sent');
  assert.equal((await resumedFor(chat.id)).length, 0);
});

await test('first-contact email is not repeated', async () => {
  const { customer, provider, chat } = await freshPair();
  await customerSend(customer, chat.id, 'First note from customer');
  await settle();
  const afterFirst = firstContactSends.length;
  const afterResumed = resumedSends.length;
  await customerSend(customer, chat.id, 'Second note from customer');
  await providerSend(provider, chat.id, 'Provider reply is here now');
  await settle();
  assert.equal(firstContactSends.length, afterFirst);
  assert.equal(resumedSends.length, afterResumed);
  const claims = await FirstContactEmail.find({ customerId: customer._id, providerId: provider._id }).lean();
  assert.equal(claims.length, 1);
  assert.equal(claims[0].idempotencyKey, `first-contact:${customer._id}:${provider._id}`);
});

await test('twenty nine minutes does not send a resumed email', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Still inside the activity window');
  await settle();
  await backdate(first.message.id, 29 * MINUTE);
  const before = resumedSends.length;
  await customerSend(customer, chat.id, 'Twenty nine minutes later');
  await settle();
  assert.equal(resumedSends.length, before);
  assert.equal((await resumedFor(chat.id)).length, 0);
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: customer._id, providerId: provider._id })),
    1,
  );
});

await test('persisted timestamps enforce the thirty minute boundary', async () => {
  const anchorAt = new Date('2026-05-01T00:00:00.000Z');
  const gaps = [
    { ms: 29 * MINUTE, sends: false },
    { ms: RESUMED_INACTIVITY_MS - 1, sends: false },
    { ms: RESUMED_INACTIVITY_MS, sends: true },
    { ms: RESUMED_INACTIVITY_MS + MINUTE, sends: true },
  ];

  for (const gap of gaps) {
    const { customer, provider, chat } = await freshPair();
    const anchor = await Message.create({
      conversationId: chat.id,
      senderId: customer._id,
      type: 'text',
      content: 'Anchor preview that must stay private',
    });
    const trigger = await Message.create({
      conversationId: chat.id,
      senderId: customer._id,
      type: 'text',
      content: 'Trigger preview that must stay private',
    });
    await stamp(anchor._id, anchorAt);
    await stamp(trigger._id, new Date(anchorAt.getTime() + gap.ms));
    const before = resumedSends.length;
    await processResumedConversation({
      conversationId: chat.id,
      messageId: trigger._id,
      senderId: customer._id,
    });
    assert.equal(resumedSends.length, before + (gap.sends ? 1 : 0));
    assert.equal((await resumedFor(chat.id)).length, gap.sends ? 1 : 0);
    if (gap.sends) {
      const claim = (await resumedFor(chat.id))[0];
      assert.equal(String(claim.anchorMessageId), String(anchor._id));
      assert.equal(String(claim.triggerMessageId), String(trigger._id));
      assert.equal(String(claim.recipientId), String(provider._id));
      assert.equal(claim.idempotencyKey, resumedIdempotencyKey(chat.id, anchor._id));
      assertGenericResumed(resumedSends.at(-1), provider.email, chat.id, [
        'Anchor preview that must stay private',
        'Trigger preview that must stay private',
        customer.name,
        provider.name,
      ]);
    }
  }
});

await test('customer message after inactivity notifies the provider', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Customer preview one');
  await settle();
  const firstClaim = await FirstContactEmail.findOne({ customerId: customer._id }).lean();
  await backdate(first.message.id, 31 * MINUTE);
  const stored = await Conversation.findById(chat.id).select('lastMessageAt').lean();
  assert.ok(Date.now() - new Date(stored.lastMessageAt).getTime() < MINUTE);
  const before = resumedSends.length;
  const second = await customerSend(customer, chat.id, 'Customer preview two');
  await settle();
  assert.equal(resumedSends.length, before + 1);
  assert.equal(firstContactSends.filter((item) => item.payload.to[0] === provider.email).length, 1);
  assertGenericResumed(resumedSends.at(-1), provider.email, chat.id, [
    'Customer preview one',
    'Customer preview two',
    customer.name,
    provider.name,
    customer.email,
    provider.email,
  ]);
  const [claim] = await resumedFor(chat.id);
  assert.equal(claim.status, 'sent');
  assert.equal(String(claim.anchorMessageId), first.message.id);
  assert.equal(String(claim.recipientId), String(provider._id));
  assert.equal(claim.idempotencyKey, resumedIdempotencyKey(chat.id, first.message.id));
  const after = await FirstContactEmail.findOne({ customerId: customer._id }).lean();
  assert.equal(after.status, firstClaim.status);
  assert.equal(after.idempotencyKey, firstClaim.idempotencyKey);
  assert.equal(String(after.messageId), String(firstClaim.messageId));
  assert.ok(second.message.id);
});

await test('provider message after inactivity emails the customer', async () => {
  const { customer, provider, chat } = await freshPair();
  const opening = await providerSend(provider, chat.id, 'Provider spoke first');
  await settle();
  assert.equal(firstContactSends.filter((item) => item.payload.to[0] === provider.email).length, 0);
  await backdate(opening.message.id, 29 * MINUTE);
  const beforeEarly = resumedSends.length;
  await providerSend(provider, chat.id, 'Still inside thirty minutes');
  await settle();
  assert.equal(resumedSends.length, beforeEarly);
  assert.equal((await resumedFor(chat.id)).length, 0);
  const early = await Message.findOne({ conversationId: chat.id, content: 'Still inside thirty minutes' }).lean();
  await backdate(opening.message.id, 60 * MINUTE);
  await backdate(early._id, 31 * MINUTE);
  const before = resumedSends.length;
  await providerSend(provider, chat.id, 'Provider spoke again');
  await settle();
  assert.equal(resumedSends.length, before + 1);
  assertGenericResumed(resumedSends.at(-1), customer.email, chat.id, [
    'Provider spoke first',
    'Provider spoke again',
    customer.name,
    provider.name,
  ]);
  const [claim] = await resumedFor(chat.id);
  assert.equal(String(claim.recipientId), String(customer._id));
  assert.equal(String(claim.senderId), String(provider._id));
  assert.equal(claim.status, 'sent');
});

await test('same activity period does not send another resumed email', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Period start');
  await settle();
  await backdate(first.message.id, 40 * MINUTE);
  await customerSend(customer, chat.id, 'Qualifying customer note');
  await providerSend(provider, chat.id, 'Reply inside the period');
  await customerSend(customer, chat.id, 'Another note inside the period');
  await settle();
  assert.equal((await resumedFor(chat.id)).length, 1);
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === provider.email).length, 1);
});

await test('a later inactivity period can send another email', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Original customer note');
  await settle();
  await backdate(first.message.id, 70 * MINUTE);
  const second = await providerSend(provider, chat.id, 'Provider returns');
  await settle();
  await backdate(second.message.id, 30 * MINUTE);
  const before = resumedSends.length;
  const third = await customerSend(customer, chat.id, 'Customer returns later');
  await settle();
  await customerSend(customer, chat.id, 'Still in the new period');
  await settle();
  assert.equal(resumedSends.length, before + 1);
  const claims = await resumedFor(chat.id);
  assert.equal(claims.length, 2);
  assert.equal(claims[0].idempotencyKey, resumedIdempotencyKey(chat.id, first.message.id));
  assert.equal(claims[1].idempotencyKey, resumedIdempotencyKey(chat.id, second.message.id));
  assert.notEqual(claims[0].idempotencyKey, claims[1].idempotencyKey);
  assert.equal(String(claims[0].recipientId), String(customer._id));
  assert.equal(String(claims[1].recipientId), String(provider._id));
  assert.equal(String(claims[1].triggerMessageId), third.message.id);
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: customer._id, providerId: provider._id })),
    1,
  );
});

await test('concurrent messages create one resumed notification', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Quiet anchor');
  await settle();
  await backdate(first.message.id, 45 * MINUTE);
  const before = resumedSends.length;
  await Promise.all([
    customerSend(customer, chat.id, 'Race message alpha'),
    customerSend(customer, chat.id, 'Race message beta'),
  ]);
  await settle();
  const claims = await resumedFor(chat.id);
  assert.equal(claims.length, 1);
  assert.equal(claims[0].status, 'sent');
  assert.equal(resumedSends.length, before + 1);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 3);
  assert.equal(String(claims[0].recipientId), String(provider._id));
  assert.notEqual(String(claims[0].recipientId), String(claims[0].senderId));
});

await test('processing one qualifying message twice keeps a single claim', async () => {
  const { customer, provider, chat } = await freshPair();
  const anchorAt = new Date('2026-02-01T00:00:00.000Z');
  const anchor = await Message.create({
    conversationId: chat.id,
    senderId: customer._id,
    type: 'text',
    content: 'Stored anchor',
  });
  const trigger = await Message.create({
    conversationId: chat.id,
    senderId: customer._id,
    type: 'text',
    content: 'Stored trigger',
  });
  await stamp(anchor._id, anchorAt);
  await stamp(trigger._id, new Date(anchorAt.getTime() + RESUMED_INACTIVITY_MS));
  const before = resumedSends.length;
  await Promise.all([
    processResumedConversation({
      conversationId: chat.id,
      messageId: trigger._id,
      senderId: customer._id,
    }),
    processResumedConversation({
      conversationId: chat.id,
      messageId: trigger._id,
      senderId: customer._id,
    }),
  ]);
  assert.equal(resumedSends.length, before + 1);
  assert.equal((await resumedFor(chat.id)).length, 1);
  assert.equal(resumedSends.at(-1).options.idempotencyKey, resumedIdempotencyKey(chat.id, anchor._id));
  assert.equal(resumedSends.at(-1).payload.to[0], provider.email);
});

await test('http and socket paths share the resumed rule', async () => {
  const httpPair = await freshPair();
  const httpFirst = await customerSend(httpPair.customer, httpPair.chat.id, 'Sent over http first');
  await settle();
  await backdate(httpFirst.message.id, 35 * MINUTE);
  await customerSend(httpPair.customer, httpPair.chat.id, 'Sent over http later');
  await settle();

  const socketPair = await freshPair();
  const socketFirst = await customerSend(socketPair.customer, socketPair.chat.id, 'Socket history');
  await settle();
  await backdate(socketFirst.message.id, 35 * MINUTE);
  await handleSendMessage(
    { userId: String(socketPair.customer._id) },
    { conversationId: socketPair.chat.id, type: 'text', content: 'Sent over socket later' },
  );
  await settle();

  assert.equal((await resumedFor(httpPair.chat.id)).length, 1);
  assert.equal((await resumedFor(socketPair.chat.id)).length, 1);
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === httpPair.provider.email).length, 1);
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === socketPair.provider.email).length, 1);
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: httpPair.customer._id })),
    1,
  );
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: socketPair.customer._id })),
    1,
  );
});

await test('normal and masked saves can notify without revealing content', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Normal history note');
  await settle();
  await backdate(first.message.id, 32 * MINUTE);
  const before = resumedSends.length;
  const masked = await customerSend(customer, chat.id, 'See https://example.com/info today');
  await settle();
  assert.equal(masked.message.isMasked, true);
  assert.equal(masked.message.content.includes('https://example.com'), false);
  assert.equal(resumedSends.length, before + 1);
  assertGenericResumed(resumedSends.at(-1), provider.email, chat.id, [
    'https://example.com',
    'example.com',
    'See https://example.com/info today',
    'Normal history note',
    customer.name,
    provider.name,
  ]);

  const filePair = await freshPair();
  const earlier = await Message.create({
    conversationId: filePair.chat.id,
    senderId: filePair.customer._id,
    type: 'text',
    content: 'Earlier customer file note',
  });
  const fileAnchor = await Message.create({
    conversationId: filePair.chat.id,
    senderId: filePair.customer._id,
    type: 'text',
    content: 'File history',
  });
  const fileMessage = await Message.create({
    conversationId: filePair.chat.id,
    senderId: filePair.customer._id,
    type: 'file',
    content: 'secret-brief.pdf',
    fileName: 'secret-brief.pdf',
  });
  const fileAt = new Date('2026-07-01T00:00:00.000Z');
  await stamp(earlier._id, new Date(fileAt.getTime() - MINUTE));
  await stamp(fileAnchor._id, fileAt);
  await stamp(fileMessage._id, new Date(fileAt.getTime() + 31 * MINUTE));
  const beforeFile = resumedSends.length;
  await processResumedConversation({
    conversationId: filePair.chat.id,
    messageId: fileMessage._id,
    senderId: filePair.customer._id,
  });
  assert.equal(resumedSends.length, beforeFile + 1);
  assertGenericResumed(resumedSends.at(-1), filePair.provider.email, filePair.chat.id, [
    'secret-brief.pdf',
    'File history',
  ]);

  const providerFile = await Message.create({
    conversationId: filePair.chat.id,
    senderId: filePair.provider._id,
    type: 'file',
    content: 'provider-only.pdf',
    fileName: 'provider-only.pdf',
  });
  await stamp(providerFile._id, new Date(fileAt.getTime() + 120 * MINUTE));
  const beforeProviderFile = resumedSends.length;
  await processResumedConversation({
    conversationId: filePair.chat.id,
    messageId: providerFile._id,
    senderId: filePair.provider._id,
  });
  assert.equal(resumedSends.length, beforeProviderFile + 1);
  assertGenericResumed(resumedSends.at(-1), filePair.customer.email, filePair.chat.id, [
    'provider-only.pdf',
    'secret-brief.pdf',
    'File history',
  ]);
});

await test('blocked messages and failed saves do not notify', async () => {
  const blocked = await freshPair();
  const blockedFirst = await customerSend(blocked.customer, blocked.chat.id, 'Before the blocked attempt');
  await settle();
  await backdate(blockedFirst.message.id, 50 * MINUTE);
  const beforeBlocked = resumedSends.length;
  await assert.rejects(() =>
    customerSend(blocked.customer, blocked.chat.id, 'Email me at person@gmail.com'),
  );
  await settle();
  assert.equal(await Message.countDocuments({ conversationId: blocked.chat.id }), 1);
  assert.equal((await resumedFor(blocked.chat.id)).length, 0);
  assert.equal(resumedSends.length, beforeBlocked);

  const invalid = await freshPair();
  const invalidFirst = await customerSend(invalid.customer, invalid.chat.id, 'Before the invalid attempt');
  await settle();
  await backdate(invalidFirst.message.id, 50 * MINUTE);
  await assert.rejects(() => customerSend(invalid.customer, invalid.chat.id, 'x'.repeat(5001)));
  await settle();
  assert.equal(await Message.countDocuments({ conversationId: invalid.chat.id }), 1);
  assert.equal((await resumedFor(invalid.chat.id)).length, 0);

  const closed = await freshPair();
  const closedFirst = await customerSend(closed.customer, closed.chat.id, 'Before the closed chat');
  await settle();
  await backdate(closedFirst.message.id, 50 * MINUTE);
  await Conversation.updateOne({ _id: closed.chat.id }, { $set: { isBlocked: true } });
  await assert.rejects(() => customerSend(closed.customer, closed.chat.id, 'This chat is closed'));
  await settle();
  assert.equal((await resumedFor(closed.chat.id)).length, 0);

  const crashed = await freshPair();
  const crashedFirst = await customerSend(crashed.customer, crashed.chat.id, 'Before the failed save');
  await settle();
  await backdate(crashedFirst.message.id, 50 * MINUTE);
  const originalCreate = Message.create.bind(Message);
  Message.create = async () => {
    throw new Error('persist failed');
  };
  try {
    await assert.rejects(() => customerSend(crashed.customer, crashed.chat.id, 'This must not notify'));
  } finally {
    Message.create = originalCreate;
  }
  await settle();
  assert.equal(await Message.countDocuments({ conversationId: crashed.chat.id }), 1);
  assert.equal((await resumedFor(crashed.chat.id)).length, 0);
});

await test('opens, reads, joins, and agreements do not send resumed mail', async () => {
  const { customer, provider, chat } = await freshPair();
  const beforeOpen = resumedSends.length;
  await openChat(customer, provider);
  await handleJoinConversation(
    { userId: String(customer._id), join() {} },
    { conversationId: chat.id },
  );
  await listMessages(String(provider._id), chat.id);
  await settle();
  assert.equal(resumedSends.length, beforeOpen);

  const first = await customerSend(customer, chat.id, 'History before agreement');
  await settle();
  await backdate(first.message.id, 60 * MINUTE);
  const beforeAgreement = resumedSends.length;
  const agreed = await createAgreement(
    { id: String(provider._id), role: 'provider' },
    chat.id,
    {
      title: 'Website build deal',
      scope: 'Build the marketing website with the agreed pages.',
      deliverables: ['Homepage'],
      fixedPrice: packagesForCategory('Website Development')['Fixed price'],
      timelineDays: 7,
      revisions: 1,
    },
  );
  await settle();
  assert.equal(agreed.message.type, 'system_agreement');
  assert.equal(resumedSends.length, beforeAgreement);
  await processResumedConversation({
    conversationId: chat.id,
    messageId: agreed.message.id,
    senderId: provider._id,
  });
  assert.equal(resumedSends.length, beforeAgreement);

  const beforeFollow = resumedSends.length;
  await customerSend(customer, chat.id, 'Right after the agreement');
  await settle();
  assert.equal(resumedSends.length, beforeFollow);

  const quiet = await freshPair();
  const quietFirst = await customerSend(quiet.customer, quiet.chat.id, 'History before a quiet agreement');
  await settle();
  const quietAgreement = await createAgreement(
    { id: String(quiet.provider._id), role: 'provider' },
    quiet.chat.id,
    {
      title: 'Quiet website deal',
      scope: 'Build the marketing website with the agreed pages.',
      deliverables: ['Homepage'],
      fixedPrice: packagesForCategory('Website Development')['Fixed price'],
      timelineDays: 7,
      revisions: 1,
    },
  );
  await backdate(quietFirst.message.id, 90 * MINUTE);
  await backdate(quietAgreement.message.id, 31 * MINUTE);
  const beforeQuiet = resumedSends.length;
  await customerSend(quiet.customer, quiet.chat.id, 'After the agreement went quiet');
  await settle();
  assert.equal(resumedSends.length, beforeQuiet + 1);
  assert.equal(resumedSends.at(-1).payload.text.includes('Quiet website deal'), false);
  assert.equal(resumedSends.at(-1).payload.text.includes('History before a quiet agreement'), false);
});

await test('first customer message stays on first-contact after a provider gap', async () => {
  const { customer, provider, chat } = await freshPair();
  const opening = await providerSend(provider, chat.id, 'Provider opened the thread');
  await settle();
  await backdate(opening.message.id, 90 * MINUTE);
  const beforeResumed = resumedSends.length;
  const beforeFirst = firstContactSends.length;
  await customerSend(customer, chat.id, 'Customer arrives much later');
  await settle();
  assert.equal(resumedSends.length, beforeResumed);
  assert.equal(firstContactSends.length, beforeFirst + 1);
  assert.equal(firstContactSends.at(-1).payload.to[0], provider.email);
  assert.equal(firstContactSends.at(-1).payload.text.includes(FIRST_CONTACT_COPY.body), true);
  assert.equal((await resumedFor(chat.id)).length, 0);
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: customer._id, providerId: provider._id })),
    1,
  );
});

await test('resend rejection and timeout keep the message and the same key', async () => {
  const rejected = await freshPair();
  const rejectedFirst = await customerSend(rejected.customer, rejected.chat.id, 'Keep this rejected note');
  await settle();
  await backdate(rejectedFirst.message.id, 33 * MINUTE);
  setResumedConversationTransportForTests(async () => ({ data: null, error: { name: 'rejected' } }));
  let rejectedMessage;
  try {
    rejectedMessage = await customerSend(rejected.customer, rejected.chat.id, 'Please save this note');
    await settle();
  } finally {
    setResumedConversationTransportForTests(recordResumed);
  }
  assert.ok(rejectedMessage.message.id);
  const rejectedClaim = (await resumedFor(rejected.chat.id))[0];
  assert.equal(rejectedClaim.status, 'failed');
  assert.equal(rejectedClaim.attemptCount, 1);
  const rejectedKey = rejectedClaim.idempotencyKey;
  const beforeRetry = resumedSends.length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, beforeRetry + 1);
  assert.equal(resumedSends.at(-1).options.idempotencyKey, rejectedKey);
  const retried = (await resumedFor(rejected.chat.id))[0];
  assert.equal(retried.status, 'sent');
  assert.equal(retried.attemptCount, 2);
  assert.equal(retried.idempotencyKey, rejectedKey);

  const timed = await freshPair();
  const timedFirst = await customerSend(timed.customer, timed.chat.id, 'Keep this timed note');
  await settle();
  await backdate(timedFirst.message.id, 33 * MINUTE);
  setResumedConversationTransportForTests(async () => {
    throw new Error('timeout');
  });
  let timedMessage;
  try {
    timedMessage = await customerSend(timed.customer, timed.chat.id, 'Please save this too');
    await settle();
  } finally {
    setResumedConversationTransportForTests(recordResumed);
  }
  assert.ok(timedMessage.message.id);
  const timedClaim = (await resumedFor(timed.chat.id))[0];
  assert.equal(timedClaim.status, 'unknown');
  assert.equal(timedClaim.idempotencyKey, resumedIdempotencyKey(timed.chat.id, timedFirst.message.id));
  const beforeUnknown = resumedSends.length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, beforeUnknown + 1);
  assert.equal(resumedSends.at(-1).options.idempotencyKey, timedClaim.idempotencyKey);
  const timedAfter = (await resumedFor(timed.chat.id))[0];
  assert.equal(timedAfter.status, 'sent');
  assert.equal(timedAfter.idempotencyKey, timedClaim.idempotencyKey);
  const afterSecondRecovery = resumedSends.length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, afterSecondRecovery);
});

await test('retry stops after two attempts and after the idempotency window', async () => {
  const { customer, provider, chat } = await freshPair();
  const anchor = await Message.create({
    conversationId: chat.id,
    senderId: customer._id,
    type: 'text',
    content: 'Saved before a failed notify',
  });
  const key = resumedIdempotencyKey(chat.id, anchor._id);
  await ResumedConversationEmail.create({
    conversationId: chat.id,
    anchorMessageId: anchor._id,
    triggerMessageId: anchor._id,
    senderId: customer._id,
    recipientId: provider._id,
    status: 'failed',
    idempotencyKey: key,
    attemptCount: 2,
    claimedAt: new Date(),
    lockedUntil: new Date(Date.now() - 60_000),
    recoveryClosed: false,
  });
  const before = resumedSends.filter((item) => item.payload.to[0] === provider.email).length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === provider.email).length, before);
  const exhausted = await ResumedConversationEmail.findOne({ idempotencyKey: key }).lean();
  assert.equal(exhausted.status, 'failed');
  assert.equal(exhausted.attemptCount, 2);
  assert.equal(exhausted.recoveryClosed, false);
  assert.equal(exhausted.idempotencyKey, key);

  const expiredPair = await freshPair();
  const expiredAnchor = await Message.create({
    conversationId: expiredPair.chat.id,
    senderId: expiredPair.customer._id,
    type: 'text',
    content: 'Old unknown send',
  });
  const expiredKey = resumedIdempotencyKey(expiredPair.chat.id, expiredAnchor._id);
  await ResumedConversationEmail.create({
    conversationId: expiredPair.chat.id,
    anchorMessageId: expiredAnchor._id,
    triggerMessageId: expiredAnchor._id,
    senderId: expiredPair.customer._id,
    recipientId: expiredPair.provider._id,
    status: 'unknown',
    idempotencyKey: expiredKey,
    attemptCount: 1,
    claimedAt: new Date(Date.now() - RESUMED_IDEMPOTENCY_WINDOW_MS - 60_000),
    lockedUntil: new Date(Date.now() - 60_000),
    recoveryClosed: false,
  });
  const beforeExpired = resumedSends.filter((item) => item.payload.to[0] === expiredPair.provider.email).length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === expiredPair.provider.email).length,
    beforeExpired,
  );
  const expired = await ResumedConversationEmail.findOne({ idempotencyKey: expiredKey }).lean();
  assert.equal(expired.recoveryClosed, true);
  assert.equal(expired.status, 'unknown');
  assert.equal(expired.idempotencyKey, expiredKey);
});

await test('startup recovery sends a pending claim once and honors the lease', async () => {
  const pendingPair = await freshPair();
  const pendingAnchor = await Message.create({
    conversationId: pendingPair.chat.id,
    senderId: pendingPair.customer._id,
    type: 'text',
    content: 'Pending after a restart',
  });
  const pendingTrigger = await Message.create({
    conversationId: pendingPair.chat.id,
    senderId: pendingPair.customer._id,
    type: 'text',
    content: 'Trigger after a restart',
  });
  const pendingKey = resumedIdempotencyKey(pendingPair.chat.id, pendingAnchor._id);
  await ResumedConversationEmail.create({
    conversationId: pendingPair.chat.id,
    anchorMessageId: pendingAnchor._id,
    triggerMessageId: pendingTrigger._id,
    senderId: pendingPair.customer._id,
    recipientId: pendingPair.provider._id,
    status: 'pending',
    idempotencyKey: pendingKey,
    attemptCount: 0,
    claimedAt: new Date(),
    lockedUntil: null,
    recoveryClosed: false,
  });
  const before = resumedSends.length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, before + 1);
  assert.equal(resumedSends.at(-1).options.idempotencyKey, pendingKey);
  assert.equal(resumedSends.at(-1).payload.to[0], pendingPair.provider.email);
  const pending = await ResumedConversationEmail.findOne({ idempotencyKey: pendingKey }).lean();
  assert.equal(pending.status, 'sent');
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, before + 1);

  const leasedPair = await freshPair();
  const leasedAnchor = await Message.create({
    conversationId: leasedPair.chat.id,
    senderId: leasedPair.provider._id,
    type: 'text',
    content: 'Leased anchor',
  });
  const leasedKey = resumedIdempotencyKey(leasedPair.chat.id, leasedAnchor._id);
  await ResumedConversationEmail.create({
    conversationId: leasedPair.chat.id,
    anchorMessageId: leasedAnchor._id,
    triggerMessageId: leasedAnchor._id,
    senderId: leasedPair.provider._id,
    recipientId: leasedPair.customer._id,
    status: 'pending',
    idempotencyKey: leasedKey,
    attemptCount: 1,
    claimedAt: new Date(),
    lockedUntil: new Date(Date.now() + 60_000),
    recoveryClosed: false,
  });
  const beforeLease = resumedSends.length;
  await recoverResumedConversationEmails(new Date());
  assert.equal(resumedSends.length, beforeLease);
  const leased = await ResumedConversationEmail.findOne({ idempotencyKey: leasedKey }).lean();
  assert.equal(leased.status, 'pending');
  assert.equal(leased.attemptCount, 1);
});

await test('recipient email, ban, and deep link stay server-side', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Authorize against the database');
  await settle();
  await backdate(first.message.id, 36 * MINUTE);
  const updatedEmail = `provider-updated-${seq}@sharework.test`;
  await User.updateOne({ _id: provider._id }, { $set: { email: updatedEmail } });
  await customerSend(customer, chat.id, 'Use the stored address');
  await settle();
  assert.equal(resumedSends.at(-1).payload.to[0], updatedEmail);
  assert.equal(hrefOf(resumedSends.at(-1)).includes('token'), false);
  assert.equal(new URL(hrefOf(resumedSends.at(-1))).searchParams.get('conversation'), chat.id);

  const banned = await freshPair();
  const bannedFirst = await customerSend(banned.customer, banned.chat.id, 'Before the ban');
  await settle();
  await backdate(bannedFirst.message.id, 36 * MINUTE);
  await User.updateOne({ _id: banned.provider._id }, { $set: { isBanned: true } });
  const beforeBanned = resumedSends.length;
  const saved = await customerSend(banned.customer, banned.chat.id, 'Recipient is banned');
  await settle();
  assert.ok(saved.message.id);
  assert.equal(resumedSends.length, beforeBanned);
  assert.equal((await resumedFor(banned.chat.id)).length, 0);

  const outsider = await makeUser('customer');
  const quiet = await freshPair();
  await assert.rejects(() => customerSend(outsider, quiet.chat.id, 'Not a participant'));
  await settle();
  assert.equal(await Message.countDocuments({ conversationId: quiet.chat.id }), 0);
  assert.equal((await resumedFor(quiet.chat.id)).length, 0);
});

const stampPair = async (gapMs, senderRole = 'provider') => {
  const pair = await freshPair();
  const anchorAt = new Date('2026-08-01T00:00:00.000Z');
  const anchor = await Message.create({
    conversationId: pair.chat.id,
    senderId: pair.customer._id,
    type: 'text',
    content: 'Recovery anchor',
  });
  const sender = senderRole === 'provider' ? pair.provider : pair.customer;
  const trigger = await Message.create({
    conversationId: pair.chat.id,
    senderId: sender._id,
    type: 'text',
    content: 'Recovery trigger',
  });
  await stamp(anchor._id, anchorAt);
  await stamp(trigger._id, new Date(anchorAt.getTime() + gapMs));
  return { ...pair, anchor, trigger, sender };
};

await test('transient claim insert retries with the same key', async () => {
  const { provider, chat, anchor, trigger, sender } = await stampPair(RESUMED_INACTIVITY_MS, 'customer');
  const original = ResumedConversationEmail.create.bind(ResumedConversationEmail);
  let failures = 2;
  ResumedConversationEmail.create = async (...args) => {
    if (failures > 0) {
      failures -= 1;
      const error = new Error('connection reset');
      error.name = 'MongoNetworkError';
      throw error;
    }
    return original(...args);
  };
  try {
    await processResumedConversation({
      conversationId: chat.id,
      messageId: trigger._id,
      senderId: sender._id,
    });
  } finally {
    ResumedConversationEmail.create = original;
  }
  assert.equal(failures, 0);
  const [claim] = await resumedFor(chat.id);
  assert.equal(claim.status, 'sent');
  assert.equal(claim.idempotencyKey, resumedIdempotencyKey(chat.id, anchor._id));
  assert.equal(resumedSends.at(-1).options.idempotencyKey, claim.idempotencyKey);
  assert.equal(resumedSends.at(-1).payload.to[0], provider.email);
  assert.equal(resumedSends.at(-1).payload.text.includes('Recovery trigger'), false);
  assert.ok(provider._id);
});

await test('duplicate key reuses the existing claim', async () => {
  const sentPair = await stampPair(RESUMED_INACTIVITY_MS);
  const sentKey = resumedIdempotencyKey(sentPair.chat.id, sentPair.anchor._id);
  await ResumedConversationEmail.create({
    conversationId: sentPair.chat.id,
    anchorMessageId: sentPair.anchor._id,
    triggerMessageId: sentPair.trigger._id,
    senderId: sentPair.sender._id,
    recipientId: sentPair.customer._id,
    status: 'sent',
    idempotencyKey: sentKey,
    attemptCount: 2,
    claimedAt: new Date(),
    lockedUntil: null,
    recoveryClosed: false,
  });
  const beforeSent = resumedSends.length;
  await processResumedConversation({
    conversationId: sentPair.chat.id,
    messageId: sentPair.trigger._id,
    senderId: sentPair.sender._id,
  });
  assert.equal(resumedSends.length, beforeSent);
  const sentClaims = await resumedFor(sentPair.chat.id);
  assert.equal(sentClaims.length, 1);
  assert.equal(sentClaims[0].status, 'sent');
  assert.equal(sentClaims[0].idempotencyKey, sentKey);

  const pendingPair = await stampPair(RESUMED_INACTIVITY_MS);
  const pendingKey = resumedIdempotencyKey(pendingPair.chat.id, pendingPair.anchor._id);
  await ResumedConversationEmail.create({
    conversationId: pendingPair.chat.id,
    anchorMessageId: pendingPair.anchor._id,
    triggerMessageId: pendingPair.trigger._id,
    senderId: pendingPair.sender._id,
    recipientId: pendingPair.customer._id,
    status: 'pending',
    idempotencyKey: pendingKey,
    attemptCount: 0,
    claimedAt: new Date(),
    lockedUntil: null,
    recoveryClosed: false,
  });
  const customerMails = () =>
    resumedSends.filter((item) => item.payload.to[0] === pendingPair.customer.email).length;
  const beforeCustomer = customerMails();
  await processResumedConversation({
    conversationId: pendingPair.chat.id,
    messageId: pendingPair.trigger._id,
    senderId: pendingPair.sender._id,
  });
  assert.equal(customerMails(), beforeCustomer + 1);
  await recoverResumedConversationEmails(new Date());
  assert.equal(customerMails(), beforeCustomer + 1);
  const pendingClaims = await resumedFor(pendingPair.chat.id);
  assert.equal(pendingClaims.length, 1);
  assert.equal(pendingClaims[0].status, 'sent');
  assert.equal(pendingClaims[0].recoveryClosed, false);
  assert.equal(pendingClaims[0].idempotencyKey, pendingKey);

  const closedPair = await stampPair(RESUMED_INACTIVITY_MS);
  const closedKey = resumedIdempotencyKey(closedPair.chat.id, closedPair.anchor._id);
  await ResumedConversationEmail.create({
    conversationId: closedPair.chat.id,
    anchorMessageId: closedPair.anchor._id,
    triggerMessageId: closedPair.trigger._id,
    senderId: closedPair.sender._id,
    recipientId: closedPair.customer._id,
    status: 'pending',
    idempotencyKey: closedKey,
    attemptCount: 1,
    claimedAt: new Date(),
    lockedUntil: null,
    recoveryClosed: true,
  });
  const beforeClosed = resumedSends.filter((item) => item.payload.to[0] === closedPair.customer.email).length;
  await processResumedConversation({
    conversationId: closedPair.chat.id,
    messageId: closedPair.trigger._id,
    senderId: closedPair.sender._id,
  });
  await recoverResumedConversationEmails(new Date());
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === closedPair.customer.email).length,
    beforeClosed,
  );
  const closed = await ResumedConversationEmail.findOne({ idempotencyKey: closedKey }).lean();
  assert.equal(closed.status, 'pending');
  assert.equal(closed.recoveryClosed, true);
});

await test('startup replay is idempotent and keeps eligibility rules', async () => {
  const eligible = await freshPair();
  const anchor = await Message.create({
    conversationId: eligible.chat.id,
    senderId: eligible.customer._id,
    type: 'text',
    content: 'Replay anchor private',
  });
  const trigger = await Message.create({
    conversationId: eligible.chat.id,
    senderId: eligible.customer._id,
    type: 'text',
    content: 'Replay trigger private',
  });
  const now = new Date();
  await stamp(anchor._id, new Date(now.getTime() - 45 * MINUTE));
  await stamp(trigger._id, now);
  const before = resumedSends.filter((item) => item.payload.to[0] === eligible.provider.email).length;
  await replayRecentResumedMessages(now);
  const afterFirst = resumedSends.filter((item) => item.payload.to[0] === eligible.provider.email);
  assert.equal(afterFirst.length, before + 1);
  assert.equal(afterFirst.at(-1).options.idempotencyKey, resumedIdempotencyKey(eligible.chat.id, anchor._id));
  assert.equal(afterFirst.at(-1).payload.text.includes('Replay trigger private'), false);
  await replayRecentResumedMessages(now);
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === eligible.provider.email).length,
    before + 1,
  );
  assert.equal((await resumedFor(eligible.chat.id)).length, 1);

  const providerReply = await freshPair();
  const replyAnchor = await Message.create({
    conversationId: providerReply.chat.id,
    senderId: providerReply.customer._id,
    type: 'text',
    content: 'Customer anchor stays private',
  });
  const replyTrigger = await Message.create({
    conversationId: providerReply.chat.id,
    senderId: providerReply.provider._id,
    type: 'text',
    content: 'Provider trigger stays private',
  });
  const replyNow = new Date();
  await stamp(replyAnchor._id, new Date(replyNow.getTime() - 45 * MINUTE));
  await stamp(replyTrigger._id, replyNow);
  const beforeReply = resumedSends.filter((item) => item.payload.to[0] === providerReply.customer.email).length;
  await replayRecentResumedMessages(replyNow);
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === providerReply.customer.email).length,
    beforeReply + 1,
  );
  await replayRecentResumedMessages(replyNow);
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === providerReply.customer.email).length,
    beforeReply + 1,
  );
  const replyClaims = await resumedFor(providerReply.chat.id);
  assert.equal(replyClaims.length, 1);
  assert.equal(String(replyClaims[0].recipientId), String(providerReply.customer._id));
  assert.equal(replyClaims[0].status, 'sent');

  const firstOnly = await freshPair();
  await Message.create({
    conversationId: firstOnly.chat.id,
    senderId: firstOnly.customer._id,
    type: 'text',
    content: 'First customer only',
  });
  const beforeFirst = resumedSends.filter((item) => item.payload.to[0] === firstOnly.provider.email).length;
  await replayRecentResumedMessages(new Date());
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === firstOnly.provider.email).length,
    beforeFirst,
  );

  const recent = await freshPair();
  const recentAnchor = await Message.create({
    conversationId: recent.chat.id,
    senderId: recent.customer._id,
    type: 'text',
    content: 'Recent anchor',
  });
  const recentTrigger = await Message.create({
    conversationId: recent.chat.id,
    senderId: recent.provider._id,
    type: 'text',
    content: 'Recent trigger',
  });
  const recentNow = new Date();
  await stamp(recentAnchor._id, new Date(recentNow.getTime() - 29 * MINUTE));
  await stamp(recentTrigger._id, recentNow);
  const beforeRecent = resumedSends.filter((item) => item.payload.to[0] === recent.customer.email).length;
  await replayRecentResumedMessages(recentNow);
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === recent.customer.email).length,
    beforeRecent,
  );

  const banned = await freshPair();
  const bannedAnchor = await Message.create({
    conversationId: banned.chat.id,
    senderId: banned.customer._id,
    type: 'text',
    content: 'Banned anchor',
  });
  const bannedTrigger = await Message.create({
    conversationId: banned.chat.id,
    senderId: banned.provider._id,
    type: 'text',
    content: 'Banned trigger',
  });
  await stamp(bannedAnchor._id, new Date(Date.now() - 50 * MINUTE));
  await User.updateOne({ _id: banned.customer._id }, { $set: { isBanned: true } });
  const beforeBanned = resumedSends.filter((item) => item.payload.to[0] === banned.customer.email).length;
  await replayRecentResumedMessages(new Date());
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === banned.customer.email).length,
    beforeBanned,
  );
  assert.equal((await resumedFor(banned.chat.id)).length, 0);
  assert.ok(bannedTrigger._id);

  const stale = await freshPair();
  const staleAnchor = await Message.create({
    conversationId: stale.chat.id,
    senderId: stale.customer._id,
    type: 'text',
    content: 'Stale anchor',
  });
  const staleTrigger = await Message.create({
    conversationId: stale.chat.id,
    senderId: stale.provider._id,
    type: 'text',
    content: 'Stale trigger',
  });
  const staleNow = new Date();
  await stamp(staleAnchor._id, new Date(staleNow.getTime() - RESUMED_IDEMPOTENCY_WINDOW_MS - 40 * MINUTE));
  await stamp(staleTrigger._id, new Date(staleNow.getTime() - RESUMED_IDEMPOTENCY_WINDOW_MS - MINUTE));
  const beforeStale = resumedSends.filter((item) => item.payload.to[0] === stale.customer.email).length;
  await replayRecentResumedMessages(staleNow);
  assert.equal(
    resumedSends.filter((item) => item.payload.to[0] === stale.customer.email).length,
    beforeStale,
  );
});

await test('a persisted message still notifies when the conversation save fails', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Saved before the failing update');
  await settle();
  await backdate(first.message.id, 35 * MINUTE);
  const originalSave = Conversation.prototype.save;
  Conversation.prototype.save = async function saveOrFail(...args) {
    if (this.lastMessage === 'Notify even if the thread save fails') {
      throw new Error('conversation save failed');
    }
    return originalSave.apply(this, args);
  };
  try {
    await assert.rejects(() =>
      customerSend(customer, chat.id, 'Notify even if the thread save fails'),
    );
    await settle();
  } finally {
    Conversation.prototype.save = originalSave;
  }
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 2);
  const [claim] = await resumedFor(chat.id);
  assert.equal(claim.status, 'sent');
  assert.equal(claim.idempotencyKey, resumedIdempotencyKey(chat.id, first.message.id));
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === provider.email).length, 1);
  assert.equal(
    (await FirstContactEmail.countDocuments({ customerId: customer._id, providerId: provider._id })),
    1,
  );
});

await test('a non-transient claim error does not loop or drop the message', async () => {
  const { customer, provider, chat } = await freshPair();
  const first = await customerSend(customer, chat.id, 'Keep this message');
  await settle();
  await backdate(first.message.id, 35 * MINUTE);
  const original = ResumedConversationEmail.create.bind(ResumedConversationEmail);
  let calls = 0;
  ResumedConversationEmail.create = async () => {
    calls += 1;
    const error = new Error('invalid claim');
    error.name = 'ValidationError';
    throw error;
  };
  try {
    const saved = await customerSend(customer, chat.id, 'Still stored after claim failure');
    await settle();
    assert.ok(saved.message.id);
  } finally {
    ResumedConversationEmail.create = original;
  }
  assert.equal(calls, 1);
  assert.equal(await Message.countDocuments({ conversationId: chat.id }), 2);
  assert.equal((await resumedFor(chat.id)).length, 0);
  assert.equal(resumedSends.filter((item) => item.payload.to[0] === provider.email).length, 0);
});

await test('otp and unrelated services do not use resumed mail', async () => {
  const beforeResumed = resumedSends.length;
  const beforeFirst = firstContactSends.length;
  const otp = await sendOtpEmail('person@example.com');
  assert.equal(otp.skipped, true);
  assert.equal(resumedSends.length, beforeResumed);
  assert.equal(firstContactSends.length, beforeFirst);
  const files = [
    'src/services/auth.service.js',
    'src/services/escrow.service.js',
    'src/services/payment.service.js',
    'src/services/project.service.js',
    'src/utils/otp.js',
  ];
  for (const rel of files) {
    const text = readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
    assert.equal(text.includes('scheduleResumedConversationEmail'), false);
    assert.equal(text.includes('ResumedConversationEmail'), false);
    assert.equal(text.includes('scheduleFirstContactEmail'), false);
    assert.equal(text.includes('FirstContactEmail'), false);
  }
  const server = readFileSync(new URL('../../src/server.js', import.meta.url), 'utf8');
  assert.equal(server.includes('recoverFirstContactEmails'), true);
  assert.equal(server.includes('recoverResumedConversationEmails'), true);
});

assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('all resumed-conversation tests passed');
