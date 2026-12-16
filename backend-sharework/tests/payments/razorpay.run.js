import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.EMAIL_TRANSPORT = 'stub';
process.env.NODE_ENV = 'test';
process.env.PORT = '5079';
process.env.JWT_SECRET = 'test-jwt-secret-value-16';
process.env.JWT_EXPIRES_IN = '1h';
process.env.JWT_REFRESH_SECRET = 'test-jwt-refresh-value-16';
process.env.JWT_REFRESH_EXPIRES_IN = '7d';
process.env.CLIENT_URL = 'http://localhost:3000';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.PLATFORM_FEE_PERCENT = '10';
process.env.GST_ON_FEE_PERCENT = '18';
process.env.AWS_ACCESS_KEY_ID = 'AKIATESTPAYMENTSUITE';
process.env.AWS_SECRET_ACCESS_KEY = 'testsecretpaymentsuite';
process.env.AWS_BUCKET = 'test-bucket';
process.env.AWS_REGION = 'ap-south-1';
process.env.RESEND_API_KEY = 're_test_payments';
process.env.RESEND_FROM = 'ShareWork <no-reply@example.com>';
process.env.OTP_EXPIRY_MIN = '10';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.PAYMENTS_ENABLED = 'true';
process.env.PAYMENT_GATEWAY = 'razorpay';
process.env.RAZORPAY_MODE = 'test';
process.env.RAZORPAY_KEY_ID = 'rzp_test_sharework_local';
process.env.RAZORPAY_KEY_SECRET = 'test_razorpay_key_secret_value';
process.env.RAZORPAY_WEBHOOK_SECRET = 'test_razorpay_webhook_secret';
process.env.RAZORPAY_MAX_ORDER_PAISE = '50000000';
delete process.env.DEV_OTP;

const memory = await MongoMemoryServer.create();
process.env.MONGODB_URI = memory.getUri();

const orders = new Map();
const payments = new Map();
const refunds = new Map();
const calls = [];
let failMode = '';
let paymentState = 'captured';

const json = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  async text() {
    return JSON.stringify(body);
  },
});

globalThis.fetch = async (url, init = {}) => {
  const href = String(url);
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ href, method: init.method, body, authorization: init.headers?.authorization || '' });
  assert.equal(href.startsWith('https://api.razorpay.com/v1'), true);
  const expectedAuth = `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`;
  assert.equal(init.headers.authorization, expectedAuth);
  if (failMode === 'timeout') {
    failMode = '';
    const error = new Error('aborted');
    error.name = 'AbortError';
    throw error;
  }
  if (failMode === 'duplicate-receipt' && init.method === 'POST' && href.endsWith('/orders')) {
    failMode = '';
    return json(400, { error: { code: 'BAD_REQUEST_ERROR', description: 'Duplicate receipt id' } });
  }
  if (init.method === 'POST' && href.endsWith('/orders')) {
    const id = `order_${body.receipt}`;
    const stored = {
      id,
      amount: body.amount,
      currency: body.currency,
      receipt: body.receipt,
      status: 'created',
      notes: body.notes,
    };
    orders.set(id, stored);
    payments.set(id, []);
    return json(200, stored);
  }
  if (init.method === 'GET' && href.includes('/payments/') && !href.includes('/refund')) {
    const paymentId = decodeURIComponent(href.split('/payments/')[1].split('/')[0]);
    const payment = [...payments.values()].flat().find((item) => item.id === paymentId);
    if (!payment) return json(404, { error: { description: 'missing' } });
    return json(200, payment);
  }
  if (init.method === 'GET' && href.includes('/orders/') && href.endsWith('/payments')) {
    const orderId = decodeURIComponent(href.split('/orders/')[1].replace('/payments', ''));
    return json(200, { items: payments.get(orderId) || [] });
  }
  if (init.method === 'GET' && href.includes('/orders/')) {
    const orderId = decodeURIComponent(href.split('/orders/')[1]);
    const order = orders.get(orderId);
    if (!order) return json(404, { error: { description: 'missing' } });
    return json(200, order);
  }
  if (init.method === 'POST' && href.includes('/refund')) {
    const paymentId = decodeURIComponent(href.split('/payments/')[1].split('/refund')[0]);
    if (failMode === 'refund-timeout') {
      failMode = '';
      const error = new Error('aborted');
      error.name = 'AbortError';
      throw error;
    }
    if (refunds.has(body.receipt)) {
      return json(400, { error: { code: 'BAD_REQUEST_ERROR', description: 'Duplicate receipt id' } });
    }
    const refund = {
      id: `rfnd_${body.receipt}`,
      amount: body.amount,
      currency: 'INR',
      receipt: body.receipt,
      payment_id: paymentId,
      status: failMode === 'refund-fail' ? 'failed' : 'processed',
    };
    if (failMode === 'refund-fail') failMode = '';
    if (failMode === 'refund-pending') {
      refund.status = 'pending';
      failMode = '';
    }
    if (failMode === 'refund-omit-amount') {
      delete refund.amount;
      failMode = '';
    }
    refunds.set(body.receipt, refund);
    return json(200, refund);
  }
  if (init.method === 'GET' && href.includes('/refunds/')) {
    const refundId = decodeURIComponent(href.split('/refunds/')[1]);
    const refund = [...refunds.values()].find((item) => item.id === refundId);
    if (!refund) return json(404, { error: { description: 'missing' } });
    return json(200, refund);
  }
  return json(404, { error: { description: 'unmocked' } });
};

const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { validateEnvironment } = await import('../../src/config/env.js');
const { CUSTOMER_PLATFORM_FEE } = await import('../../src/constants/fees.js');
const { calculateFee } = await import('../../src/services/escrow.service.js');
const { chargePaise, rupeesToPaise } = await import('../../src/services/paymentMoney.js');
const { createOrder, verifyCheckoutPayment, adminReconcileOrder, adminReconcileRefund, listPaymentReviews } = await import('../../src/services/payment.service.js');
const { handleRazorpayWebhook } = await import('../../src/services/razorpayPayment.service.js');
const { verifyRazorpayCheckoutSignature } = await import('../../src/services/razorpay.client.js');
const { refundEscrow, releaseEscrow, splitEscrow, forceReleaseEscrow } = await import('../../src/services/escrow.service.js');
const { resolveDispute } = await import('../../src/services/admin.service.js');
const { startWork, submitDeliverable, createDispute } = await import('../../src/services/project.service.js');
const { redactSecrets } = await import('../../src/utils/redact.js');
const Conversation = (await import('../../src/models/Conversation.js')).default;
const Dispute = (await import('../../src/models/Dispute.js')).default;
const Escrow = (await import('../../src/models/Escrow.js')).default;
const GatewayOrder = (await import('../../src/models/GatewayOrder.js')).default;
const GatewayRefund = (await import('../../src/models/GatewayRefund.js')).default;
const Project = (await import('../../src/models/Project.js')).default;
const Transaction = (await import('../../src/models/Transaction.js')).default;
const User = (await import('../../src/models/User.js')).default;

await connectDb();

let failed = 0;
const test = async (name, fn) => {
  try {
    await fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error);
  }
};

let seq = 0;
const makeUser = (role) => User.create({
  name: role === 'customer' ? 'Customer One' : 'Provider One',
  email: `${role}-${seq}-${Date.now()}@sharework.test`,
  phone: `9${String(++seq).padStart(9, '0')}`,
  passwordHash: 'hash',
  role,
  isVerified: true,
});

const makeProject = async (customer, provider, overrides = {}) => {
  const conversation = await Conversation.create({
    participants: [customer._id, provider._id],
    escrowStatus: 'none',
  });
  return Project.create({
    customerId: customer._id,
    providerId: provider._id,
    conversationId: conversation._id,
    title: 'Payment project',
    scope: 'Build the agreed scope',
    deliverables: ['Source'],
    fixedPrice: 5000,
    timelineDays: 7,
    deadline: new Date(Date.now() + 86400000),
    status: 'agreement_pending',
    ...overrides,
  });
};

const capture = (orderId, amount, status = paymentState) => {
  const payment = {
    id: `pay_${orderId}`,
    order_id: orderId,
    amount,
    currency: 'INR',
    status,
  };
  const list = payments.get(orderId) || [];
  list.push(payment);
  payments.set(orderId, list);
  const order = orders.get(orderId);
  if (order && status === 'captured') order.status = 'paid';
  return payment;
};

const baseEnv = () => ({
  NODE_ENV: 'test',
  PORT: '5079',
  MONGODB_URI: process.env.MONGODB_URI,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: '1h',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET,
  JWT_REFRESH_EXPIRES_IN: '7d',
  CLIENT_URL: 'https://app.example.com',
  CORS_ORIGIN: 'https://app.example.com',
  PLATFORM_FEE_PERCENT: '10',
  GST_ON_FEE_PERCENT: '18',
  OTP_EXPIRY_MIN: '10',
  BCRYPT_SALT_ROUNDS: '10',
  RESEND_API_KEY: 're_test_payments',
  RESEND_FROM: 'ShareWork <no-reply@example.com>',
  PAYMENTS_ENABLED: 'true',
  PAYMENT_GATEWAY: 'razorpay',
  RAZORPAY_MODE: 'test',
  RAZORPAY_KEY_ID: 'rzp_test_sharework_local',
  RAZORPAY_KEY_SECRET: 'test_razorpay_key_secret_value',
  RAZORPAY_WEBHOOK_SECRET: 'test_razorpay_webhook_secret',
});

await test('a 5000 rupee project charges 509900 paise and escrows only the project price', async () => {
  assert.equal(CUSTOMER_PLATFORM_FEE, 99);
  assert.equal(chargePaise(5000), 509900);
  assert.equal(rupeesToPaise(5000), 500000);
  const { fee, gst, net } = calculateFee(5000);
  assert.equal(fee, 500);
  assert.equal(gst, 90);
  assert.equal(net, 4410);
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider);
  calls.length = 0;
  const created = await createOrder(customer._id, project._id);
  assert.equal(created.amount, 509900);
  assert.equal(created.currency, 'INR');
  assert.equal(created.mode, 'test');
  assert.equal(created.keyId, 'rzp_test_sharework_local');
  assert.equal(calls[0].body.amount, 509900);
  assert.equal(calls[0].body.payment.capture, 'automatic');
  const again = await createOrder(customer._id, project._id);
  assert.equal(again.razorpayOrderId, created.razorpayOrderId);
  assert.equal(calls.filter((call) => call.method === 'POST' && call.href.endsWith('/orders')).length, 1);
  capture(created.razorpayOrderId, 509900);
  const funded = await verifyCheckoutPayment(customer._id, { projectId: project._id });
  assert.equal(funded.funded, true);
  const escrow = await Escrow.findOne({ projectId: project._id });
  assert.equal(escrow.amount, 5000);
  assert.equal(escrow.status, 'locked');
});

await test('captured payment refunds 500000 paise and not the platform fee', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider);
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, 509900);
  await verifyCheckoutPayment(customer._id, { projectId: project._id });
  calls.length = 0;
  const refunded = await refundEscrow(project._id);
  assert.equal(refunded.escrow.status, 'refunded');
  const post = calls.find((call) => call.method === 'POST' && call.href.includes('/refund'));
  assert.equal(post.body.amount, 500000);
  assert.notEqual(post.body.amount, 509900);
  assert.equal(post.body.speed, 'normal');
  const tx = await Transaction.findOne({ projectId: project._id, type: 'refund' });
  assert.equal(tx.amount, 5000);
});

await test('authorized or wrong amount does not fund escrow', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount, 'authorized');
  const pending = await verifyCheckoutPayment(customer._id, { projectId: project._id });
  assert.equal(pending.funded, false);
  assert.equal(await Escrow.countDocuments({ projectId: project._id }), 0);
  payments.set(created.razorpayOrderId, []);
  capture(created.razorpayOrderId, 1, 'captured');
  const wrongPayment = await verifyCheckoutPayment(customer._id, { projectId: project._id });
  assert.equal(wrongPayment.funded, false);
  assert.equal(await Escrow.countDocuments({ projectId: project._id }), 0);
  orders.get(created.razorpayOrderId).amount = 1;
  await assert.rejects(
    () => verifyCheckoutPayment(customer._id, { projectId: project._id }),
    /does not match/,
  );
});

await test('bad checkout signature is rejected', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  const payment = capture(created.razorpayOrderId, created.amount);
  const valid = verifyRazorpayCheckoutSignature(created.razorpayOrderId, payment.id, crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${created.razorpayOrderId}|${payment.id}`)
    .digest('hex'));
  assert.equal(valid, true);
  await assert.rejects(() => verifyCheckoutPayment(customer._id, {
    projectId: project._id,
    razorpayPaymentId: payment.id,
    razorpayOrderId: created.razorpayOrderId,
    razorpaySignature: 'deadbeef',
  }), /signature/);
  assert.equal(await Escrow.countDocuments({ projectId: project._id }), 0);
});

await test('one unsettled gateway order is unique per project', async () => {
  await GatewayOrder.syncIndexes();
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const row = {
    projectId: project._id,
    customerId: customer._id,
    gateway: 'razorpay',
    fixedPricePaise: 10000,
    platformFeePaise: 9900,
    amountPaise: 59900,
    currency: 'INR',
  };
  await GatewayOrder.create({
    ...row,
    merchantOrderId: `unsettled-a-${project._id}`,
    idempotencyKey: `unsettled-a-${project._id}`,
    state: 'create_uncertain',
  });
  await assert.rejects(
    () => GatewayOrder.create({
      ...row,
      merchantOrderId: `unsettled-b-${project._id}`,
      idempotencyKey: `unsettled-b-${project._id}`,
      state: 'open',
    }),
    /E11000|duplicate key/i,
  );
  assert.equal(await GatewayOrder.countDocuments({ projectId: project._id }), 1);
});

await test('timeout does not create a second order', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  failMode = 'timeout';
  await assert.rejects(() => createOrder(customer._id, project._id), /did not finish/);
  const uncertain = await GatewayOrder.findOne({ projectId: project._id, state: 'create_uncertain' });
  assert.ok(uncertain);
  await assert.rejects(() => createOrder(customer._id, project._id), /did not finish/);
  assert.equal(await GatewayOrder.countDocuments({ projectId: project._id }), 1);
});

await test('webhook signature, duplicate funding, and late failure', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount);
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: { id: `pay_${created.razorpayOrderId}`, order_id: created.razorpayOrderId, status: 'captured' } } },
  });
  const signature = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
  const bad = await handleRazorpayWebhook({ rawBody: raw, signature: 'nope', eventId: 'evt_bad' });
  assert.equal(bad.statusCode, 400);
  const first = await handleRazorpayWebhook({ rawBody: raw, signature, eventId: 'evt_once' });
  const second = await handleRazorpayWebhook({ rawBody: raw, signature, eventId: 'evt_once' });
  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(await Escrow.countDocuments({ projectId: project._id }), 1);
  const late = JSON.stringify({ event: 'payment.failed', payload: { payment: { entity: { order_id: created.razorpayOrderId, status: 'failed' } } } });
  const lateSig = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(late).digest('hex');
  const ignored = await handleRazorpayWebhook({ rawBody: late, signature: lateSig, eventId: 'evt_late' });
  assert.equal(ignored.statusCode, 200);
  assert.equal((await Escrow.findOne({ projectId: project._id })).status, 'locked');
});

await test('refund timeout reuses the same receipt', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount);
  await verifyCheckoutPayment(customer._id, { projectId: project._id });
  failMode = 'refund-timeout';
  await assert.rejects(() => refundEscrow(project._id), /did not finish/);
  const first = await GatewayRefund.findOne({ projectId: project._id });
  failMode = '';
  const refunded = await refundEscrow(project._id);
  assert.equal(refunded.escrow.status, 'refunded');
  assert.equal(await GatewayRefund.countDocuments({ projectId: project._id, kind: 'full' }), 1);
  assert.equal((await GatewayRefund.findOne({ projectId: project._id })).merchantRefundId, first.merchantRefundId);
});

await test('a processed refund without an amount does not change the ledger', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount);
  await verifyCheckoutPayment(customer._id, { projectId: project._id });
  failMode = 'refund-omit-amount';
  await assert.rejects(() => refundEscrow(project._id), /amount did not match/);
  assert.equal((await Escrow.findOne({ projectId: project._id })).status, 'locked');
  assert.equal(await Transaction.countDocuments({ projectId: project._id, type: 'refund' }), 0);
  assert.equal((await GatewayRefund.findOne({ projectId: project._id })).gatewayStatus, 'pending');
});

await test('a second order is not created while the first Razorpay order is unsettled', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider);
  const first = await createOrder(customer._id, project._id);
  const before = calls.length;
  const second = await createOrder(customer._id, project._id);
  assert.equal(second.razorpayOrderId, first.razorpayOrderId);
  assert.equal(await GatewayOrder.countDocuments({ projectId: project._id, gateway: 'razorpay' }), 1);
  assert.equal(calls.slice(before).some((call) => call.method === 'POST' && call.href.endsWith('/orders')), false);
});

await test('pending and failed refunds do not release the ledger', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const pendingProject = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, pendingProject._id);
  capture(created.razorpayOrderId, created.amount);
  await verifyCheckoutPayment(customer._id, { projectId: pendingProject._id });
  failMode = 'refund-pending';
  await assert.rejects(() => refundEscrow(pendingProject._id), /pending at Razorpay/);
  assert.equal((await Escrow.findOne({ projectId: pendingProject._id })).status, 'locked');
  const failedProject = await makeProject(customer, provider, { fixedPrice: 100 });
  const failedOrder = await createOrder(customer._id, failedProject._id);
  capture(failedOrder.razorpayOrderId, failedOrder.amount);
  await verifyCheckoutPayment(customer._id, { projectId: failedProject._id });
  failMode = 'refund-fail';
  await assert.rejects(() => refundEscrow(failedProject._id), /did not complete/);
  assert.equal(await Transaction.countDocuments({ projectId: failedProject._id, type: 'refund' }), 0);
});

await test('release and refund cannot both succeed', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount);
  await verifyCheckoutPayment(customer._id, { projectId: project._id });
  await Project.updateOne({ _id: project._id }, { status: 'delivered' });
  const results = await Promise.allSettled([
    releaseEscrow(project._id),
    refundEscrow(project._id),
  ]);
  const escrow = await Escrow.findOne({ projectId: project._id });
  assert.equal(['released', 'refunded'].includes(escrow.status), true);
  assert.equal(results.filter((item) => item.status === 'fulfilled').length <= 2, true);
  const releaseCount = await Transaction.countDocuments({ projectId: project._id, type: 'escrow_release' });
  const refundCount = await Transaction.countDocuments({ projectId: project._id, type: 'refund' });
  assert.equal(releaseCount + refundCount, 1);
});

await test('dispute rejection restores the previous status and split is refused', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const admin = await makeUser('admin');
  const project = await makeProject(customer, provider, { status: 'delivered' });
  await Escrow.create({
    projectId: project._id,
    customerId: customer._id,
    providerId: provider._id,
    amount: 100,
    status: 'locked',
    fundingFinalized: true,
  });
  project.workStartedAt = new Date();
  project.status = 'delivered';
  await project.save();
  const opened = await createDispute(customer._id, project._id, {
    reason: 'Scope',
    description: 'The delivery does not match the agreement.',
  });
  assert.equal(opened.project.status, 'disputed');
  await assert.rejects(() => forceReleaseEscrow(project._id), /dispute/);
  const closed = await resolveDispute(opened.dispute.id, {
    resolution: 'Continue the delivered project',
    refund: false,
    split: false,
  }, admin);
  assert.equal(closed.dispute.status, 'resolved');
  assert.equal((await Project.findById(project._id)).status, 'delivered');
  await assert.rejects(() => resolveDispute(opened.dispute.id, {
    resolution: 'no',
    refund: false,
    split: true,
  }, admin), /already resolved|Split/);
  await assert.rejects(() => splitEscrow(project._id), /Split refunds are not available/);
});

await test('work cannot start or be submitted before escrow is locked', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  await assert.rejects(() => startWork(provider._id, project._id), /locked/);
  await assert.rejects(() => submitDeliverable(provider._id, project._id, { message: 'done' }, [{ originalname: 'a.txt' }]), /locked/);
  const created = await createOrder(customer._id, project._id);
  capture(created.razorpayOrderId, created.amount);
  await verifyCheckoutPayment(customer._id, { projectId: project._id });
  await assert.rejects(() => submitDeliverable(provider._id, project._id, { message: 'done' }, [{ originalname: 'a.txt' }]), /Start work/);
  const started = await startWork(provider._id, project._id);
  assert.ok(started.project.workStartedAt);
  const again = await startWork(provider._id, project._id);
  assert.equal(again.alreadyStarted, true);
  assert.equal(String((await Project.findById(project._id)).workStartedAt), String(new Date(started.project.workStartedAt)));
});

await test('razorpay rows stay readable and secrets are redacted', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider);
  const created = await createOrder(customer._id, project._id);
  const loaded = await GatewayOrder.findOne({ merchantOrderId: created.orderId });
  assert.equal(loaded.gateway, 'razorpay');
  assert.equal(loaded.razorpayOrderId, created.razorpayOrderId);
  const redacted = redactSecrets(`Basic abcdef== RAZORPAY_KEY_SECRET=${process.env.RAZORPAY_KEY_SECRET}`);
  assert.equal(redacted.includes(process.env.RAZORPAY_KEY_SECRET), false);
  const adminUi = readFileSync(new URL('../../../admin-frontend-sharework/components/disputes/DisputeCard.js', import.meta.url), 'utf8');
  assert.equal(adminUi.includes('Split 50/50'), false);
  const legal = readFileSync(new URL('../../../customer-and-provider-frontend-sharework/src/lib/legal-content.ts', import.meta.url), 'utf8');
  assert.equal(legal.includes('Rs. 49'), true);
  assert.equal(legal.includes('LEGAL REVIEW REQUIRED'), true);
});

await test('startup accepts Razorpay configuration and rejects another gateway', async () => {
  const started = validateEnvironment({
    ...baseEnv(),
    NODE_ENV: 'production',
    PAYMENTS_ENABLED: 'true',
  });
  assert.equal(started.success, true);
  assert.equal(started.data.PAYMENT_GATEWAY, 'razorpay');
  assert.equal(started.data.RAZORPAY_MODE, 'test');
  const otherGateway = validateEnvironment({ ...baseEnv(), PAYMENT_GATEWAY: 'stripe' });
  assert.equal(otherGateway.success, false);
  const missingWebhook = validateEnvironment({
    ...baseEnv(),
    NODE_ENV: 'production',
    PAYMENTS_ENABLED: 'true',
    RAZORPAY_WEBHOOK_SECRET: '',
  });
  assert.equal(missingWebhook.success, false);
});

await test('public checkout creates only a Razorpay order', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider);
  const created = await createOrder(customer._id, project._id);
  assert.equal(typeof created.razorpayOrderId, 'string');
  assert.equal(created.paymentSessionId, undefined);
  assert.equal(created.keyId, process.env.RAZORPAY_KEY_ID);
  assert.equal(await GatewayOrder.countDocuments({ projectId: project._id }), 1);
  assert.equal((await GatewayOrder.findOne({ projectId: project._id })).gateway, 'razorpay');
});

await test('admin reconciliation reads Razorpay before funding or refunding', async () => {
  const customer = await makeUser('customer');
  const provider = await makeUser('provider');
  const project = await makeProject(customer, provider, { fixedPrice: 100 });
  const created = await createOrder(customer._id, project._id);
  const listed = await listPaymentReviews();
  assert.equal(listed.reviews.some((review) => review.orderId === created.orderId), true);
  const pending = await adminReconcileOrder(created.orderId);
  assert.equal(pending.funded, false);
  assert.equal((await Escrow.findOne({ projectId: project._id })), null);
  capture(created.razorpayOrderId, created.amount);
  const funded = await adminReconcileOrder(created.orderId);
  assert.equal(funded.funded, true);
  assert.equal((await Escrow.findOne({ projectId: project._id })).amount, 100);
  failMode = 'refund-pending';
  await assert.rejects(() => refundEscrow(project._id), /pending at Razorpay/);
  const stored = await GatewayRefund.findOne({ projectId: project._id });
  const remote = refunds.get(stored.merchantRefundId);
  remote.status = 'processed';
  remote.amount = stored.amountPaise;
  const reconciled = await adminReconcileRefund(created.orderId, stored.merchantRefundId);
  assert.equal(reconciled.resolved, true);
  assert.equal((await Escrow.findOne({ projectId: project._id })).status, 'refunded');
  assert.equal(await Transaction.countDocuments({ projectId: project._id, type: 'refund' }), 1);
});

await test('environment rejects a missing flag, a live test-key mismatch, and placeholders', async () => {
  const disabled = validateEnvironment({ ...baseEnv(), PAYMENTS_ENABLED: '' });
  assert.equal(disabled.success, true);
  assert.equal(disabled.data.PAYMENTS_ENABLED, false);
  const mismatch = validateEnvironment({ ...baseEnv(), RAZORPAY_MODE: 'live', RAZORPAY_KEY_ID: 'rzp_test_sharework_local' });
  assert.equal(mismatch.success, false);
  const placeholder = validateEnvironment({ ...baseEnv(), RAZORPAY_KEY_SECRET: 'replace_me_secret' });
  assert.equal(placeholder.success, false);
});

await disconnectDb();
await memory.stop();
if (failed) {
  console.error(`${failed} razorpay test(s) failed`);
  process.exit(1);
}
console.log('razorpay payment tests passed');
process.exit(0);
