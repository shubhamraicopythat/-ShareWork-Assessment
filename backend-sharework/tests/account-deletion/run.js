import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5059';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'https://sharework-customer-provider.vercel.app/';
process.env.CORS_ORIGIN = 'https://sharework-customer-provider.vercel.app';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTACCOUNTDELETION';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretaccountdeletion';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_account_deletion';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { assertIsolatedTestEnvironment } = await import('../../src/services/email/liveTransport.js');
assertIsolatedTestEnvironment();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const Conversation = (await import('../../src/models/Conversation.js')).default;
const CustomerProfile = (await import('../../src/models/CustomerProfile.js')).default;
const Escrow = (await import('../../src/models/Escrow.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const Notification = (await import('../../src/models/Notification.js')).default;
const Project = (await import('../../src/models/Project.js')).default;
const ProviderProfile = (await import('../../src/models/ProviderProfile.js')).default;
const Review = (await import('../../src/models/Review.js')).default;
const StoredFile = (await import('../../src/models/StoredFile.js')).default;
const Transaction = (await import('../../src/models/Transaction.js')).default;
const User = (await import('../../src/models/User.js')).default;
const { deleteUserAccount, previewUserDeletion } = await import(
  '../../src/services/accountDeletion.service.js'
);

let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed += 1;
  console.log(`ok ${name}`);
};

await connectDb();

const makeUser = (overrides) =>
  User.create({
    name: 'Test User',
    email: `${Math.random().toString(36).slice(2, 10)}@example.com`,
    passwordHash: 'x'.repeat(60),
    role: 'customer',
    isVerified: true,
    ...overrides,
  });

const customer = await makeUser({ name: 'Deleted Customer', role: 'customer' });
const provider = await makeUser({ name: 'Kept Provider', role: 'provider' });
const admin = await makeUser({ name: 'Admin Actor', role: 'admin' });

await CustomerProfile.create({ userId: customer._id, totalSpent: 0 });
await ProviderProfile.create({
  userId: provider._id,
  title: 'Full-stack developer',
  categories: ['Website Development'],
  startingPrice: 2999,
});
const gig = await Gig.create({
  providerId: provider._id,
  title: 'SaaS dashboard build',
  category: 'Website Development',
  description: 'Build a responsive dashboard with auth and billing.',
  packages: [{ name: 'Fixed price', description: 'Fixed price build', fixedPrice: 2999, deliveryDays: 7, revisions: 2 }],
});
const conversation = await Conversation.create({
  participants: [customer._id, provider._id],
  gigId: gig._id,
  lastMessage: 'hey need a website build',
});
const message = await Message.create({
  conversationId: conversation._id,
  senderId: customer._id,
  content: 'hey need a website build',
});
const project = await Project.create({
  customerId: customer._id,
  providerId: provider._id,
  gigId: gig._id,
  conversationId: conversation._id,
  title: 'SaaS Dashboard Build',
  scope: 'Build responsive dashboard with analytics, auth, billing.',
  deliverables: ['Source code', 'Figma'],
  fixedPrice: 2999,
  timelineDays: 7,
  deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  status: 'escrow_funded',
});
await Escrow.create({
  projectId: project._id,
  customerId: customer._id,
  providerId: provider._id,
  amount: 2999,
  fee: 499,
  gst: 90,
  net: 2410,
  status: 'locked',
});
await Transaction.create({
  projectId: project._id,
  userId: customer._id,
  type: 'escrow_fund',
  amount: 3498,
  netAmount: 3498,
  status: 'completed',
});
await Review.create({
  projectId: project._id,
  customerId: customer._id,
  providerId: provider._id,
  rating: 5,
  comment: 'Great work',
});
await Notification.create({ userId: customer._id, type: 'system', title: 'Welcome' });
await StoredFile.create({
  ownerId: customer._id,
  kind: 'attachment',
  conversationId: conversation._id,
  originalName: 'brief.txt',
  mimeType: 'text/plain',
  size: 12,
});

const preview = await previewUserDeletion(customer._id);
await check('preview reports the attached data', () => {
  assert.equal(preview.counts.projects, 1);
  assert.equal(preview.counts.messages, 1);
  assert.equal(preview.counts.files, 1);
  assert.equal(preview.counts.reviews, 1);
});
await check('preview blocks deletion while escrow holds money', () => {
  const codes = preview.blockers.map((blocker) => blocker.code);
  assert.ok(codes.includes('escrow_locked'), `expected escrow_locked, saw ${codes.join(',')}`);
  assert.ok(codes.includes('live_projects'));
});

await check('deletion without force is refused while money is held', async () => {
  await assert.rejects(
    () => deleteUserAccount(customer._id, {}, { _id: admin._id }),
    (error) => error.statusCode === 409,
  );
});

const result = await deleteUserAccount(customer._id, { force: true, reason: 'test cleanup' }, { _id: admin._id });

await check('forced deletion reports the account as deleted', () => {
  assert.equal(result.deleted, true);
});
await check('user, profiles, work, money and chat rows are gone', async () => {
  assert.equal(await User.findById(customer._id), null);
  assert.equal(await CustomerProfile.countDocuments({ userId: customer._id }), 0);
  assert.equal(await Project.countDocuments({ customerId: customer._id }), 0);
  assert.equal(await Escrow.countDocuments({ customerId: customer._id }), 0);
  assert.equal(await Transaction.countDocuments({ userId: customer._id }), 0);
  assert.equal(await Review.countDocuments({ customerId: customer._id }), 0);
  assert.equal(await Notification.countDocuments({ userId: customer._id }), 0);
  assert.equal(await StoredFile.countDocuments({ ownerId: customer._id }), 0);
  assert.equal(await Conversation.countDocuments({ participants: customer._id }), 0);
  assert.equal(await Message.countDocuments({ senderId: customer._id }), 0);
});
await check('the other party keeps their own account and gig', async () => {
  assert.ok(await User.findById(provider._id));
  assert.ok(await ProviderProfile.findOne({ userId: provider._id }));
  assert.ok(await Gig.findById(gig._id));
});

await disconnectDb();
await memory.stop();

assert.equal(passed, 6);
console.log('all account-deletion tests passed');
