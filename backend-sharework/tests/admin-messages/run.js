import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5057';
process.env.JWT_SECRET = 'test-jwt-secret-value-17';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-17';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTADMINMESSAGES';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretadminmessages';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_admin_messages';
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
const Conversation = (await import('../../src/models/Conversation.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const User = (await import('../../src/models/User.js')).default;
const {
  createConversation,
  getUnreadMessageTotal,
  listConversationsForAdmin,
  listMessages,
  sendMessage,
} = await import('../../src/services/conversation.service.js');
const { signAccessToken } = await import('../../src/utils/jwt.js');
const { validateEnvironment } = await import('../../src/config/env.js');

let seq = 0;
const nextPhone = () => `7${String(++seq).padStart(9, '0')}`;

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

await test('platform unread count tracks messages waiting to be read', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const chat = await openChat(customer, provider);

  assert.equal((await getUnreadMessageTotal()).unreadCount, 0);

  await sendMessage(String(customer._id), chat.id, { type: 'text', content: 'First message' });
  assert.equal((await getUnreadMessageTotal()).unreadCount, 1);

  await sendMessage(String(customer._id), chat.id, { type: 'text', content: 'Second message' });
  assert.equal((await getUnreadMessageTotal()).unreadCount, 2);

  await listMessages(String(provider._id), chat.id);
  assert.equal((await getUnreadMessageTotal()).unreadCount, 0);

  await sendMessage(String(provider._id), chat.id, { type: 'text', content: 'Provider reply' });
  assert.equal((await getUnreadMessageTotal()).unreadCount, 1);
});

await test('admin inbox lists conversations with unread per thread', async () => {
  await Conversation.deleteMany({});
  await Message.deleteMany({});

  const first = await makeUser('customer');
  const second = await makeUser('customer');
  const provider = await makeUser('provider');
  const chatA = await openChat(first, provider);
  const chatB = await openChat(second, provider);

  await sendMessage(String(first._id), chatA.id, { type: 'text', content: 'Alpha brief for the job' });
  await sendMessage(String(second._id), chatB.id, { type: 'text', content: 'Beta brief for the job' });
  await sendMessage(String(provider._id), chatB.id, { type: 'text', content: 'Reply on beta' });

  const all = await listConversationsForAdmin();
  assert.equal(all.total, 2);
  assert.equal(all.conversations.length, 2);
  const byId = Object.fromEntries(all.conversations.map((item) => [item.id, item]));
  assert.equal(byId[chatA.id].unread, 1);
  // chatB: the customer has not read the provider reply and the provider has not read the brief.
  assert.equal(byId[chatB.id].unread, 2);
  assert.equal(byId[chatA.id].lastMessage, 'Alpha brief for the job');
  assert.equal(
    byId[chatA.id].participants.every((participant) => typeof participant === 'object' && participant.name),
    true,
  );

  // Newest activity first: provider replied in chatB last.
  assert.equal(all.conversations[0].id, chatB.id);

  const byName = await listConversationsForAdmin({ q: provider.name });
  assert.equal(byName.total, 2);

  const byMessage = await listConversationsForAdmin({ q: 'Alpha brief' });
  assert.equal(byMessage.total, 1);
  assert.equal(byMessage.conversations[0].id, chatA.id);

  const noMatch = await listConversationsForAdmin({ q: 'nothing-matches-this' });
  assert.equal(noMatch.total, 0);

  const paged = await listConversationsForAdmin({ page: 2, limit: 1 });
  assert.equal(paged.conversations.length, 1);
  assert.equal(paged.pageSize, 1);
});

await test('admin endpoints require an admin token', async () => {
  const { createApp } = await import('../../src/app.js');
  const app = createApp();
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (path, user) => {
    const response = await fetch(`${base}${path}`, {
      headers: user ? { authorization: `Bearer ${signAccessToken(user)}` } : {},
    });
    return { status: response.status, body: await response.json().catch(() => ({})) };
  };

  try {
    const anonymous = await call('/api/admin/conversations/unread-count');
    assert.equal(anonymous.status, 401);

    const customer = await makeUser('customer');
    const denied = await call('/api/admin/conversations/unread-count', customer);
    assert.equal(denied.status, 403);

    const admin = await makeUser('admin');
    const allowed = await call('/api/admin/conversations/unread-count', admin);
    assert.equal(allowed.status, 200);
    assert.equal(allowed.body.success, true);
    assert.equal(allowed.body.unreadCount, (await getUnreadMessageTotal()).unreadCount);

    const inbox = await call('/api/admin/conversations?page=1&limit=10', admin);
    assert.equal(inbox.status, 200);
    assert.equal(inbox.body.success, true);
    assert.equal(Array.isArray(inbox.body.conversations), true);
    assert.equal(inbox.body.pageSize, 10);

    const badQuery = await call('/api/admin/conversations?page=0', admin);
    assert.equal(badQuery.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

await test('environment still validates for test config', () => {
  const result = validateEnvironment(process.env);
  assert.equal(result.success, true);
});

assert.equal(liveEmailAttemptCount(), 0);
await disconnectDb();
await memory.stop();

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('all admin-messages tests passed');
