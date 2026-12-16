import ConnectionRequest from '../models/ConnectionRequest.js';
import ConnectionRequestNotification from '../models/ConnectionRequestNotification.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { Resend } from 'resend';
import { sendWithResendClient } from './email/liveTransport.js';
import {
  buildAdminRequestUrl,
  buildCustomerConversationUrl,
  buildCustomerHomeUrl,
  renderAdminNewRequestEmail,
  renderCustomerConfirmationEmail,
  renderCustomerPendingEmail,
} from './connectionRequestTemplates.js';

const resend = new Resend(env.RESEND_API_KEY);

/** Resend replays the same Idempotency-Key for 24 hours. */
export const CONNECTION_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

const RECOVERY_LEASE_MS = 2 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 2;
const CLAIM_INSERT_ATTEMPTS = 3;
const TRANSIENT_DB_CODES = new Set([6, 7, 89, 91, 189, 9001, 10107, 11600, 11602]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CUSTOMER_CONNECTION_EVENTS = Object.freeze(['customer_pending', 'customer_confirmation']);

const inflight = new Set();

const logFailure = () => {
  console.error('Connection-request email failed');
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const errorCode = (error) => error?.code ?? error?.cause?.code;

const transientDbError = (error) => {
  const name = error?.name || error?.cause?.name || '';
  if (name === 'MongoNetworkError' || name === 'MongoServerSelectionError' || name === 'MongoTimeoutError') {
    return true;
  }
  return TRANSIENT_DB_CODES.has(errorCode(error));
};

const validEmail = (email) => EMAIL_PATTERN.test(String(email || '').trim());

const defaultConnectionRequestTransport = (payload, options) => sendWithResendClient(resend, payload, options);

let connectionRequestTransport = defaultConnectionRequestTransport;

export const setConnectionRequestTransportForTests = (transport) => {
  connectionRequestTransport = transport ?? defaultConnectionRequestTransport;
};

export const connectionRequestIdempotencyKey = (requestId, event, recipientId) =>
  `connection-request:${requestId}:${event}:${recipientId}`;

const loadExistingClaim = (fields) =>
  ConnectionRequestNotification.findOne({
    $or: [
      { requestId: fields.requestId, event: fields.event, recipientId: fields.recipientId },
      { idempotencyKey: fields.idempotencyKey },
    ],
  });

const insertClaim = async (fields) => {
  let lastError;
  for (let attempt = 1; attempt <= CLAIM_INSERT_ATTEMPTS; attempt += 1) {
    try {
      return await ConnectionRequestNotification.create(fields);
    } catch (error) {
      if (errorCode(error) === 11000) {
        const existing = await loadExistingClaim(fields);
        if (existing) return existing;
        logFailure();
        return null;
      }
      lastError = error;
      if (!transientDbError(error) || attempt === CLAIM_INSERT_ATTEMPTS) {
        throw error;
      }
      console.error('Connection-request claim insert retry');
      await pause(25 * attempt);
    }
  }
  throw lastError;
};

const eligibleAdmins = () =>
  User.find({ role: 'admin', isBanned: false, isVerified: true })
    .select('email name isBanned isVerified role')
    .lean();

const renderForClaim = (request, claim, parties) => {
  const adminUrl = buildAdminRequestUrl(request._id);
  const customerUrl =
    claim.event === 'customer_confirmation'
      ? buildCustomerConversationUrl(request.conversationId)
      : buildCustomerHomeUrl();
  const data = {
    requestId: String(request._id),
    customerName: parties.customer?.name,
    customerEmail: parties.customer?.email,
    providerName: parties.provider?.name,
    serviceName: request.serviceName,
    status: request.initialStatus,
    createdAt: request.createdAt,
    adminUrl,
    customerUrl,
  };

  if (claim.event === 'admin_new_request') return renderAdminNewRequestEmail(data);
  if (claim.event === 'customer_pending') return renderCustomerPendingEmail(data);
  return renderCustomerConfirmationEmail(data);
};

const sendRendered = async ({ to, rendered, idempotencyKey }) => {
  if (!env.RESEND_FROM || !validEmail(to)) {
    logFailure();
    return { outcome: 'failed', id: null };
  }

  try {
    const result = await connectionRequestTransport(
      {
        from: env.RESEND_FROM,
        to: [to],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      },
      { idempotencyKey },
    );

    if (result?.error) {
      logFailure();
      return { outcome: 'failed', id: null };
    }

    return { outcome: 'sent', id: result?.data?.id ?? null };
  } catch {
    logFailure();
    return { outcome: 'unknown', id: null };
  }
};

const closePermanent = (id) =>
  ConnectionRequestNotification.updateOne(
    { _id: id },
    { $set: { status: 'failed', recoveryClosed: true, lockedUntil: null } },
  );

export const suppressUnsentCustomerConnectionClaims = () =>
  ConnectionRequestNotification.updateMany(
    {
      event: { $in: CUSTOMER_CONNECTION_EVENTS },
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: { $ne: true },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const finishSend = async (claim) => {
  if (CUSTOMER_CONNECTION_EVENTS.includes(claim.event)) {
    await ConnectionRequestNotification.updateOne(
      { _id: claim._id },
      { $set: { recoveryClosed: true, lockedUntil: null } },
    );
    return 'suppressed';
  }

  const [request, recipient] = await Promise.all([
    ConnectionRequest.findById(claim.requestId).lean(),
    User.findById(claim.recipientId).select('name email role isBanned isVerified').lean(),
  ]);

  if (!request || !recipient || recipient.isBanned || !validEmail(recipient.email)) {
    await closePermanent(claim._id);
    return 'failed';
  }

  if (claim.event === 'admin_new_request' && (recipient.role !== 'admin' || !recipient.isVerified)) {
    await closePermanent(claim._id);
    return 'failed';
  }

  const parties = {
    customer: await User.findById(request.customerId).select('name email').lean(),
    provider: await User.findById(request.providerId).select('name').lean(),
  };
  const rendered = renderForClaim(request, claim, parties);
  const result = await sendRendered({
    to: recipient.email,
    rendered,
    idempotencyKey: claim.idempotencyKey,
  });

  await ConnectionRequestNotification.updateOne(
    { _id: claim._id },
    {
      $set: {
        status: result.outcome,
        resendMessageId: result.id || '',
        lockedUntil: null,
        recipientEmail: recipient.email,
      },
    },
  );

  return result.outcome;
};

const acquireFilter = (now) => ({
  status: { $in: ['pending', 'failed', 'unknown'] },
  recoveryClosed: false,
  claimedAt: { $gte: new Date(now.getTime() - CONNECTION_EMAIL_WINDOW_MS) },
  attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
});

const acquireUpdate = (now) => ({
  $set: { lockedUntil: new Date(now.getTime() + RECOVERY_LEASE_MS) },
  $inc: { attemptCount: 1 },
});

const closeExpiredClaims = (now) =>
  ConnectionRequestNotification.updateMany(
    {
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: false,
      claimedAt: { $lt: new Date(now.getTime() - CONNECTION_EMAIL_WINDOW_MS) },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const drainClaims = async (now) => {
  for (;;) {
    const claim = await ConnectionRequestNotification.findOneAndUpdate(
      acquireFilter(now),
      acquireUpdate(now),
      { new: true, sort: { claimedAt: 1, _id: 1 } },
    );

    if (!claim) return;

    const outcome = await finishSend(claim);
    if (outcome !== 'sent' && claim.attemptCount < MAX_SEND_ATTEMPTS) {
      await pause(25 * claim.attemptCount);
    }
  }
};

const claimFields = (request, event, recipient) => ({
  requestId: request._id,
  event,
  recipientId: recipient._id,
  recipientEmail: String(recipient.email).trim(),
  idempotencyKey: connectionRequestIdempotencyKey(request._id, event, recipient._id),
  status: 'pending',
  snapshotStatus: request.initialStatus,
  attemptCount: 0,
  lockedUntil: null,
  claimedAt: new Date(),
  recoveryClosed: false,
  resendMessageId: '',
});

export const ensureConnectionRequestClaims = async (requestId) => {
  const request = await ConnectionRequest.findById(requestId);
  if (!request) return [];

  const admins = await eligibleAdmins();

  const recipients = [];
  for (const admin of admins) {
    if (!validEmail(admin.email)) continue;
    recipients.push({ event: 'admin_new_request', user: admin });
  }

  const claims = [];
  for (const item of recipients) {
    const claim = await insertClaim(claimFields(request, item.event, item.user));
    if (claim) claims.push(claim);
  }
  return claims;
};

export const processConnectionRequestEmails = async (requestId, now = new Date()) => {
  await suppressUnsentCustomerConnectionClaims();
  await ensureConnectionRequestClaims(requestId);
  await drainClaims(now);
};

export const scheduleConnectionRequestEmails = (requestId) => {
  const job = processConnectionRequestEmails(requestId)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });

  inflight.add(job);
  return job;
};

export const settleConnectionRequestJobs = () => Promise.all([...inflight]);

const ensureRecentClaims = async (now) => {
  const since = new Date(now.getTime() - CONNECTION_EMAIL_WINDOW_MS);
  const requests = await ConnectionRequest.find({ createdAt: { $gte: since } }).select('_id').lean();
  for (const request of requests) {
    try {
      await ensureConnectionRequestClaims(request._id);
    } catch {
      logFailure();
    }
  }
};

export const recoverConnectionRequestEmails = async (now = new Date()) => {
  await suppressUnsentCustomerConnectionClaims();
  await closeExpiredClaims(now);
  await ensureRecentClaims(now);
  await drainClaims(now);
};
