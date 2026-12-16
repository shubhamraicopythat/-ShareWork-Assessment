import ConnectionRequest from '../models/ConnectionRequest.js';
import ProviderOnlineNotification from '../models/ProviderOnlineNotification.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { Resend } from 'resend';
import { sendWithResendClient } from './email/liveTransport.js';
import { buildAdminRequestUrl, renderAdminProviderOnlineEmail } from './connectionRequestTemplates.js';

const resend = new Resend(env.RESEND_API_KEY);

const WINDOW_MS = 24 * 60 * 60 * 1000;
const RECOVERY_LEASE_MS = 2 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 2;
const CLAIM_INSERT_ATTEMPTS = 3;
const TRANSIENT_DB_CODES = new Set([6, 7, 89, 91, 189, 9001, 10107, 11600, 11602]);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inflight = new Set();

const logFailure = () => {
  console.error('Provider-online email failed');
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

const defaultProviderOnlineTransport = (payload, options) => sendWithResendClient(resend, payload, options);

let providerOnlineTransport = defaultProviderOnlineTransport;

export const setProviderOnlineTransportForTests = (transport) => {
  providerOnlineTransport = transport ?? defaultProviderOnlineTransport;
};

export const pendingEpisodeMs = (request) => {
  const history = request?.statusHistory ?? [];
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index]?.status === 'pending' && history[index]?.at) {
      const ms = new Date(history[index].at).getTime();
      if (Number.isFinite(ms)) return ms;
    }
  }
  const created = new Date(request?.createdAt ?? Date.now()).getTime();
  return Number.isFinite(created) ? created : Date.now();
};

export const providerOnlineIdempotencyKey = (requestId, episodeMs, recipientId) =>
  `provider-online:${requestId}:${episodeMs}:${recipientId}`;

const eligibleAdmins = () =>
  User.find({ role: 'admin', isBanned: false, isVerified: true })
    .select('email name isBanned isVerified role')
    .lean();

const loadExistingClaim = (fields) =>
  ProviderOnlineNotification.findOne({
    $or: [
      {
        requestId: fields.requestId,
        recipientId: fields.recipientId,
        episodeMs: fields.episodeMs,
      },
      { idempotencyKey: fields.idempotencyKey },
    ],
  });

const insertClaim = async (fields) => {
  let lastError;
  for (let attempt = 1; attempt <= CLAIM_INSERT_ATTEMPTS; attempt += 1) {
    try {
      return await ProviderOnlineNotification.create(fields);
    } catch (error) {
      if (errorCode(error) === 11000) {
        const existing = await loadExistingClaim(fields);
        if (existing) return existing;
        logFailure();
        return null;
      }
      lastError = error;
      if (!transientDbError(error) || attempt === CLAIM_INSERT_ATTEMPTS) throw error;
      console.error('Provider-online claim insert retry');
      await pause(25 * attempt);
    }
  }
  throw lastError;
};

const closeWithoutSend = (id) =>
  ProviderOnlineNotification.updateOne(
    { _id: id },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const finishSend = async (claim) => {
  const [request, recipient] = await Promise.all([
    ConnectionRequest.findById(claim.requestId).lean(),
    User.findById(claim.recipientId).select('name email role isBanned isVerified').lean(),
  ]);

  if (
    !request ||
    request.status !== 'pending' ||
    pendingEpisodeMs(request) !== claim.episodeMs ||
    !recipient ||
    recipient.role !== 'admin' ||
    recipient.isBanned ||
    !recipient.isVerified ||
    !validEmail(recipient.email)
  ) {
    await closeWithoutSend(claim._id);
    return 'suppressed';
  }

  const [customer, provider] = await Promise.all([
    User.findById(request.customerId).select('name').lean(),
    User.findById(request.providerId).select('name').lean(),
  ]);
  const rendered = renderAdminProviderOnlineEmail({
    requestId: String(request._id),
    customerName: customer?.name,
    providerName: provider?.name,
    providerId: String(request.providerId),
    status: request.status,
    availability: 'Online',
    updatedAt: new Date(),
    adminUrl: buildAdminRequestUrl(request._id),
  });

  if (!env.RESEND_FROM || !validEmail(recipient.email)) {
    logFailure();
    await ProviderOnlineNotification.updateOne(
      { _id: claim._id },
      { $set: { status: 'failed', lockedUntil: null, recipientEmail: recipient.email || '' } },
    );
    return 'failed';
  }

  let outcome = 'failed';
  let resendMessageId = '';
  try {
    const result = await providerOnlineTransport(
      {
        from: env.RESEND_FROM,
        to: [recipient.email],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      },
      { idempotencyKey: claim.idempotencyKey },
    );
    if (result?.error) {
      logFailure();
    } else {
      outcome = 'sent';
      resendMessageId = result?.data?.id ?? '';
    }
  } catch {
    logFailure();
    outcome = 'unknown';
  }

  await ProviderOnlineNotification.updateOne(
    { _id: claim._id },
    {
      $set: {
        status: outcome,
        resendMessageId,
        lockedUntil: null,
        recipientEmail: recipient.email,
      },
    },
  );
  return outcome;
};

const acquireFilter = (now) => ({
  status: { $in: ['pending', 'failed', 'unknown'] },
  recoveryClosed: false,
  claimedAt: { $gte: new Date(now.getTime() - WINDOW_MS) },
  attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
});

const acquireUpdate = (now) => ({
  $set: { lockedUntil: new Date(now.getTime() + RECOVERY_LEASE_MS) },
  $inc: { attemptCount: 1 },
});

const closeExpiredClaims = (now) =>
  ProviderOnlineNotification.updateMany(
    {
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: false,
      claimedAt: { $lt: new Date(now.getTime() - WINDOW_MS) },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const drainClaims = async (now) => {
  for (;;) {
    const claim = await ProviderOnlineNotification.findOneAndUpdate(
      acquireFilter(now),
      acquireUpdate(now),
      { new: true, sort: { claimedAt: 1, _id: 1 } },
    );
    if (!claim) return;
    const outcome = await finishSend(claim);
    if (outcome !== 'sent' && outcome !== 'suppressed' && claim.attemptCount < MAX_SEND_ATTEMPTS) {
      await pause(25 * claim.attemptCount);
    }
  }
};

const ensureClaimsForRequest = async (request) => {
  if (request.status !== 'pending') return [];
  const episodeMs = pendingEpisodeMs(request);
  const admins = await eligibleAdmins();
  const claims = [];
  for (const admin of admins) {
    if (!validEmail(admin.email)) continue;
    const claim = await insertClaim({
      requestId: request._id,
      providerId: request.providerId,
      recipientId: admin._id,
      recipientEmail: String(admin.email).trim(),
      episodeMs,
      idempotencyKey: providerOnlineIdempotencyKey(request._id, episodeMs, admin._id),
      status: 'pending',
      attemptCount: 0,
      lockedUntil: null,
      claimedAt: new Date(),
      recoveryClosed: false,
      resendMessageId: '',
    });
    if (claim) claims.push(claim);
  }
  return claims;
};

export const processProviderOnlineEmails = async (providerId, now = new Date()) => {
  const requests = await ConnectionRequest.find({ providerId, status: 'pending' });
  for (const request of requests) {
    await ensureClaimsForRequest(request);
  }
  await drainClaims(now);
};

export const scheduleProviderOnlineEmails = (providerId) => {
  const job = processProviderOnlineEmails(providerId)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });
  inflight.add(job);
  return job;
};

export const settleProviderOnlineJobs = () => Promise.all([...inflight]);

export const recoverProviderOnlineEmails = async (now = new Date()) => {
  await closeExpiredClaims(now);
  await drainClaims(now);
};
