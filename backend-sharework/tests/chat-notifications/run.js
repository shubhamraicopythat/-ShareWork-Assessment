import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5059';
process.env.JWT_SECRET = 'test-jwt-secret-value-19';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-19';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTCHATNOTIFY';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretchatnotify';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_chat_notifications';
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
const User = (await import('../../src/models/User.js')).default;
const { createConversation, sendMessage } = await import('../../src/services/conversation.service.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { validateEnvironment } = await import('../../src/config/env.js');

let seq = 0;
const nextPhone = () => `8${String(++seq).padStart(9, '0')}`;

const makeUser = (role) =>
  User.create({
    name: `${role} ${seq + 1}`,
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

/** One chat entry per thread: the count lives on the conversation, never on the message. */
const chatEntries = (body, userId) =>
  (body.conversations ?? [])
    .map((item) => Number(item.unreadCount?.[userId] ?? 0))
    .filter((count) => count > 0);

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

const { createApp } = await import('../../src/app.js');
const app = createApp();
const server = await new Promise((resolve) => {
  const instance = app.listen(0, () => resolve(instance));
});
const base = `http://127.0.0.1:${server.address().port}`;

const call = async (method, path, user, body) => {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(user ? { authorization: `Bearer ${signAccessToken(user)}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: response.status, body: await response.json().catch(() => ({})) };
};

try {
  await test('a thread with new messages is one bell entry carrying the message count', async () => {
    const customer = await makeUser('customer');
    const provider = await makeUser('provider');
    const chat = await openChat(customer, provider);
    const customerId = String(customer._id);
    const providerId = String(provider._id);

    const empty = await call('GET', '/api/conversations', customer);
    assert.equal(empty.status, 200);
    assert.equal(chatEntries(empty.body, customerId).length, 0);

    await sendMessage(providerId, chat.id, { type: 'text', content: 'Brief for you' });
    await sendMessage(providerId, chat.id, { type: 'text', content: 'Second message' });
    await sendMessage(providerId, chat.id, { type: 'text', content: 'Third message' });

    const inbox = await call('GET', '/api/conversations', customer);
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body.conversations.length, 1);
    assert.equal(Number(inbox.body.conversations[0].unreadCount[customerId]), 3);
    assert.deepEqual(chatEntries(inbox.body, customerId), [3]);

    // The provider wrote those messages, so they stay read for the provider.
    const providerInbox = await call('GET', '/api/conversations', provider);
    assert.equal(chatEntries(providerInbox.body, providerId).length, 0);
  });

  await test('marking a thread read clears the count for that user only', async () => {
    const customer = await makeUser('customer');
    const provider = await makeUser('provider');
    const chat = await openChat(customer, provider);
    const customerId = String(customer._id);
    const providerId = String(provider._id);

    await sendMessage(providerId, chat.id, { type: 'text', content: 'One' });
    await sendMessage(customerId, chat.id, { type: 'text', content: 'Two' });

    const before = await call('GET', '/api/conversations', customer);
    assert.equal(Number(before.body.conversations[0].unreadCount[customerId]), 1);
    assert.equal(Number(before.body.conversations[0].unreadCount[providerId]), 1);

    const read = await call('POST', `/api/conversations/${chat.id}/read`, customer);
    assert.equal(read.status, 200);
    assert.equal(read.body.success, true);
    assert.equal(read.body.conversationId, chat.id);
    assert.equal(read.body.unreadCount, 0);
    assert.equal(read.body.cleared, 1);

    const after = await call('GET', '/api/conversations', customer);
    assert.deepEqual(chatEntries(after.body, customerId), []);
    // The provider's own unread message is untouched by the customer's read.
    assert.equal(Number(after.body.conversations[0].unreadCount[providerId]), 1);

    const providerInbox = await call('GET', '/api/conversations', provider);
    assert.deepEqual(chatEntries(providerInbox.body, providerId), [1]);

    // Idempotent: reading again reports nothing cleared and keeps the count at zero.
    const again = await call('POST', `/api/conversations/${chat.id}/read`, customer);
    assert.equal(again.status, 200);
    assert.equal(again.body.cleared, 0);
    const stillRead = await call('GET', '/api/conversations', customer);
    assert.deepEqual(chatEntries(stillRead.body, customerId), []);
  });

  await test('messages arriving while the thread is open are read without piling up', async () => {
    const customer = await makeUser('customer');
    const provider = await makeUser('provider');
    const chat = await openChat(customer, provider);
    const customerId = String(customer._id);

    for (const content of ['First', 'Second', 'Third', 'Fourth']) {
      await sendMessage(String(provider._id), chat.id, { type: 'text', content });
      // The open thread marks each arrival read, exactly as the chat page does.
      const read = await call('POST', `/api/conversations/${chat.id}/read`, customer);
      assert.equal(read.status, 200);

      const inbox = await call('GET', '/api/conversations', customer);
      assert.deepEqual(chatEntries(inbox.body, customerId), []);
    }
  });

  await test('opening the transcript still clears unread for older clients', async () => {
    const customer = await makeUser('customer');
    const provider = await makeUser('provider');
    const chat = await openChat(customer, provider);
    const customerId = String(customer._id);

    await sendMessage(String(provider._id), chat.id, { type: 'text', content: 'Ping' });

    const before = await call('GET', '/api/conversations', customer);
    assert.deepEqual(chatEntries(before.body, customerId), [1]);

    const transcript = await call('GET', `/api/conversations/${chat.id}/messages?limit=10`, customer);
    assert.equal(transcript.status, 200);
    assert.equal(transcript.body.messages.length, 1);

    const after = await call('GET', '/api/conversations', customer);
    assert.deepEqual(chatEntries(after.body, customerId), []);
  });

  await test('read endpoint rejects anonymous calls, strangers, and bad ids', async () => {
    const customer = await makeUser('customer');
    const provider = await makeUser('provider');
    const outsider = await makeUser('customer');
    const chat = await openChat(customer, provider);

    const anonymous = await call('POST', `/api/conversations/${chat.id}/read`, null);
    assert.equal(anonymous.status, 401);

    const stranger = await call('POST', `/api/conversations/${chat.id}/read`, outsider);
    assert.equal(stranger.status, 403);

    const badId = await call('POST', '/api/conversations/not-an-object-id/read', customer);
    assert.equal(badId.status, 400);

    const missing = await call('POST', '/api/conversations/507f1f77bcf86cd799439099/read', customer);
    assert.equal(missing.status, 404);
  });

  await test('two chats keep separate entries and a combined total', async () => {
    const first = await makeUser('customer');
    const second = await makeUser('customer');
    const provider = await makeUser('provider');
    const chatA = await openChat(first, provider);
    const chatB = await openChat(second, provider);
    const providerId = String(provider._id);

    await sendMessage(String(first._id), chatA.id, { type: 'text', content: 'Alpha' });
    await sendMessage(String(second._id), chatB.id, { type: 'text', content: 'Beta' });
    await sendMessage(String(second._id), chatB.id, { type: 'text', content: 'Beta again' });

    const inbox = await call('GET', '/api/conversations', provider);
    const entries = chatEntries(inbox.body, providerId);
    assert.equal(entries.length, 2);
    assert.equal(entries.reduce((sum, count) => sum + count, 0), 3);

    const byId = Object.fromEntries(
      inbox.body.conversations.map((item) => [item.id, Number(item.unreadCount[providerId] ?? 0)]),
    );
    assert.equal(byId[chatA.id], 1);
    assert.equal(byId[chatB.id], 2);
  });

  await test('environment still validates for test config', () => {
    const result = validateEnvironment(process.env);
    assert.equal(result.success, true);
  });
} finally {
  await new Promise((resolve) => server.close(resolve));
}

assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('all chat-notification tests passed');
