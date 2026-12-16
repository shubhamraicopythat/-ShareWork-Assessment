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
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTMULTIAGREEMENT';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretmultiagreement';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_multi_agreement';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const Conversation = (await import('../../src/models/Conversation.js')).default;
const Gig = (await import('../../src/models/Gig.js')).default;
const Message = (await import('../../src/models/Message.js')).default;
const Project = (await import('../../src/models/Project.js')).default;
const User = (await import('../../src/models/User.js')).default;
const {
  approveAgreement,
  completeAgreement,
  createAgreement,
  createConversation,
  listConversationAgreements,
  listMessages,
  sendMessage,
} = await import('../../src/services/conversation.service.js');

await connectDb();

const asUser = (doc) => ({
  id: String(doc._id),
  role: doc.role,
  email: doc.email,
  name: doc.name,
  isVerified: true,
  isBanned: false,
  moderationStatus: 'active',
});

const customer = await User.create({
  name: 'Client User',
  email: 'client@example.com',
  passwordHash: '$2a$10$abcdefghijklmnopqrstuv',
  role: 'customer',
  isVerified: true,
});

const provider = await User.create({
  name: 'Expert Provider',
  email: 'provider@example.com',
  passwordHash: '$2a$10$abcdefghijklmnopqrstuv',
  role: 'provider',
  isVerified: true,
});

const gig = await Gig.create({
  providerId: provider._id,
  title: 'Full Stack Development',
  category: 'Website Development',
  description: 'Clean modern web apps built with speed and polish',
  packages: [
    { name: 'Fixed price', fixedPrice: 2999, description: 'Starter pack', deliveryDays: 3, revisions: 2 },
  ],
  status: 'active',
});

const { conversation } = await createConversation(asUser(customer), {
  providerId: provider._id,
  gigId: gig._id,
});

// Test 1: Provider creates Agreement 1
const ag1 = await createAgreement(asUser(provider), conversation.id, {
  title: 'Agreement One Project',
  scope: 'Detailed scope description with sufficient length for validation',
  deliverables: ['Code repository', 'Deployment guide'],
  fixedPrice: 2999,
  timelineDays: 5,
  revisions: 2,
});

assert.equal(ag1.message.agreement.agreementNumber, 1);
assert.equal(ag1.message.agreement.status, 'pending');
console.log('ok agreement 1 created with agreementNumber: 1');

// Test 2: Reject creating Agreement 2 while Agreement 1 is still open
await assert.rejects(
  () =>
    createAgreement(asUser(provider), conversation.id, {
      title: 'Agreement Two Attempt',
      scope: 'This should fail because agreement 1 is still pending or open',
      deliverables: ['Something'],
      fixedPrice: 2999,
      timelineDays: 5,
      revisions: 2,
    }),
  (err) => err.message.includes('already active'),
);
console.log('ok duplicate active agreement is rejected');

// Test 3: Customer approves Agreement 1
const approvedAg1 = await approveAgreement(asUser(customer), conversation.id, ag1.message.id);
assert.equal(approvedAg1.message.agreement.status, 'approved');
assert.equal(approvedAg1.project.agreementNumber, 1);
console.log('ok agreement 1 approved, project created with agreementNumber: 1');

// Send a discussion message during Agreement 1
await sendMessage(customer._id, conversation.id, { type: 'text', content: 'Working on Agreement 1 now' });

// Test: Provider cannot mark Agreement 1 as Done without customer payment
await assert.rejects(
  async () => completeAgreement(asUser(provider), conversation.id, ag1.message.id),
  /Payment must be completed by the customer/,
);
console.log('ok complete agreement rejected before customer payment');

// Customer completes payment (escrow locked, project in progress)
await Project.findByIdAndUpdate(approvedAg1.project.id, { status: 'in_progress', 'escrow.status': 'locked' });

// Test 4: Provider marks Agreement 1 as Done after payment
const done1 = await completeAgreement(asUser(provider), conversation.id, ag1.message.id);
assert.equal(done1.agreement.agreement.status, 'completed');
assert.equal(done1.markerMessage.type, 'agreement_done');
assert.equal(done1.markerMessage.agreementNumber, 1);
console.log('ok agreement 1 marked as done, closing marker created');

// Check project status also updated to completed
const p1 = await Project.findById(approvedAg1.project.id);
assert.equal(p1.status, 'completed');
assert.ok(p1.completedAt);
console.log('ok project 1 completed and timestamped');

// Test 5: Discussion messages for next project in Current chat
await sendMessage(customer._id, conversation.id, { type: 'text', content: 'Discussing project 2 terms' });
await sendMessage(provider._id, conversation.id, { type: 'text', content: 'Agreed on scope for project 2' });

// Current chat should only contain the 2 messages sent after Agreement 1 was completed
const currentAfterDone1 = await listMessages(customer._id, conversation.id);
assert.equal(currentAfterDone1.chapter, 'current');
assert.equal(currentAfterDone1.messages.length, 2);
assert.equal(currentAfterDone1.messages[0].content, 'Discussing project 2 terms');
assert.equal(currentAfterDone1.messages[1].content, 'Agreed on scope for project 2');
console.log('ok Current chat shows ONLY messages after last closing marker');

// Test 6: Provider creates Agreement 2
const ag2 = await createAgreement(asUser(provider), conversation.id, {
  title: 'Agreement Two Project',
  scope: 'Detailed scope description with sufficient length for agreement 2',
  deliverables: ['Feature 2 deliverable'],
  fixedPrice: 2999,
  timelineDays: 7,
  revisions: 1,
});

assert.equal(ag2.message.agreement.agreementNumber, 2);
console.log('ok agreement 2 created with agreementNumber: 2');

// Customer approves Agreement 2, provider marks Agreement 2 as done
const approvedAg2 = await approveAgreement(asUser(customer), conversation.id, ag2.message.id);
assert.equal(approvedAg2.message.agreement.status, 'approved');
assert.equal(approvedAg2.project.agreementNumber, 2);

// Customer completes payment for agreement 2
await Project.findByIdAndUpdate(approvedAg2.project.id, { status: 'in_progress', 'escrow.status': 'locked' });

const done2 = await completeAgreement(asUser(provider), conversation.id, ag2.message.id);
assert.equal(done2.agreement.agreement.status, 'completed');
assert.equal(done2.markerMessage.agreementNumber, 2);
console.log('ok agreement 2 marked as done, closing marker 2 created');

// Test 7: Dropdown agreements list
const dropdown = await listConversationAgreements(customer._id, conversation.id);
assert.equal(dropdown.agreements.length, 2);
assert.equal(dropdown.canCreateAgreement, true);
assert.equal(dropdown.agreements[0].agreementNumber, 2);
assert.equal(dropdown.agreements[0].hasChapter, true);
assert.equal(dropdown.agreements[1].agreementNumber, 1);
assert.equal(dropdown.agreements[1].hasChapter, true);
console.log('ok listConversationAgreements returns dropdown items with newest first');

// Test 8: Chapter-based message filtering
// Chapter 1: from start up to Agreement 1 marker
const chapter1 = await listMessages(customer._id, conversation.id, { agreementId: ag1.message.id });
assert.ok(chapter1.messages.length > 0);
assert.ok(chapter1.messages.some((m) => m.type === 'system_agreement' && m.agreement?.agreementNumber === 1));
assert.ok(chapter1.messages.some((m) => m.type === 'agreement_done' && m.agreementNumber === 1));
assert.ok(!chapter1.messages.some((m) => m.content === 'Discussing project 2 terms'));
console.log('ok chapter 1 contains only messages up to closing marker 1');

// Chapter 2: after Marker 1 up to Marker 2
const chapter2 = await listMessages(customer._id, conversation.id, { agreementId: ag2.message.id });
assert.ok(chapter2.messages.length > 0);
assert.ok(chapter2.messages.some((m) => m.content === 'Discussing project 2 terms'));
assert.ok(chapter2.messages.some((m) => m.type === 'system_agreement' && m.agreement?.agreementNumber === 2));
assert.ok(chapter2.messages.some((m) => m.type === 'agreement_done' && m.agreementNumber === 2));
assert.ok(!chapter2.messages.some((m) => m.content === 'Working on Agreement 1 now'));
console.log('ok chapter 2 contains messages strictly between marker 1 and marker 2');

// Current chat is currently empty after Agreement 2 marker
const currentNow = await listMessages(customer._id, conversation.id);
assert.equal(currentNow.messages.length, 0);
console.log('ok Current chat is fresh and empty after Agreement 2 done');

// Send message in Current now
await sendMessage(provider._id, conversation.id, { type: 'text', content: 'Ready for project 3?' });
const currentAfterNew = await listMessages(customer._id, conversation.id);
assert.equal(currentAfterNew.messages.length, 1);
assert.equal(currentAfterNew.messages[0].content, 'Ready for project 3?');
console.log('ok new messages land in Current chat seamlessly');

await disconnectDb();
await memory.stop();
console.log('all multi-agreement backend tests passed successfully!');
