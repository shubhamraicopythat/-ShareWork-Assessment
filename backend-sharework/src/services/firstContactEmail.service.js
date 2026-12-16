import Conversation from '../models/Conversation.js';
import FirstContactEmail from '../models/FirstContactEmail.js';
import Message from '../models/Message.js';
import User from '../models/User.js';
import { sendFirstContactEmail } from './mail.service.js';

/** Resend replays the same Idempotency-Key for 24 hours. Confirmed against Resend docs. */
export const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;
const RECOVERY_LEASE_MS = 2 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 2;

const inflight = new Set();

const participantId = (value) => String(value?._id ?? value);

const logFailure = () => {
  console.error('First-contact email failed');
};

const acquireFilter = (now) => ({
  status: { $in: ['pending', 'failed', 'unknown'] },
  recoveryClosed: false,
  claimedAt: { $gte: new Date(now.getTime() - IDEMPOTENCY_WINDOW_MS) },
  attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
});

const acquireUpdate = (now) => ({
  $set: { lockedUntil: new Date(now.getTime() + RECOVERY_LEASE_MS) },
  $inc: { attemptCount: 1 },
});

const closeExpiredClaims = (now) =>
  FirstContactEmail.updateMany(
    {
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: false,
      claimedAt: { $lt: new Date(now.getTime() - IDEMPOTENCY_WINDOW_MS) },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const finishSend = async (claim) => {
  const provider = await User.findById(claim.providerId).select('email role isBanned').lean();

  if (!provider?.email || provider.role !== 'provider' || provider.isBanned) {
    await FirstContactEmail.updateOne(
      { _id: claim._id },
      { $set: { status: 'failed', lockedUntil: null } },
    );
    return;
  }

  const result = await sendFirstContactEmail({
    to: provider.email,
    conversationId: claim.conversationId,
    idempotencyKey: claim.idempotencyKey,
    role: provider.role,
  });

  await FirstContactEmail.updateOne(
    { _id: claim._id },
    {
      $set: {
        status: result.outcome,
        providerMessageId: result.id || '',
        lockedUntil: null,
      },
    },
  );
};

const deliverClaim = async (id, now) => {
  const claim = await FirstContactEmail.findOneAndUpdate(
    { _id: id, ...acquireFilter(now) },
    acquireUpdate(now),
    { new: true },
  );

  if (!claim) {
    return;
  }

  await finishSend(claim);
};

const hasEarlierCustomerMessage = async ({ customerId, providerId, messageId, messageCreatedAt }) => {
  const threads = await Conversation.find({
    participants: { $all: [customerId, providerId], $size: 2 },
  })
    .select('_id')
    .lean();

  if (threads.length === 0) {
    return false;
  }

  const prior = await Message.exists({
    conversationId: { $in: threads.map((thread) => thread._id) },
    senderId: customerId,
    $or: [
      { createdAt: { $lt: messageCreatedAt } },
      { createdAt: messageCreatedAt, _id: { $lt: messageId } },
    ],
  });

  return Boolean(prior);
};

export const processFirstContact = async ({ conversationId, messageId, messageCreatedAt, senderId }) => {
  const sender = await User.findById(senderId).select('role isBanned').lean();
  if (!sender || sender.role !== 'customer' || sender.isBanned) {
    return;
  }

  const conversation = await Conversation.findById(conversationId).select('participants').lean();
  if (!conversation) {
    return;
  }

  const providerId = (conversation.participants ?? [])
    .map(participantId)
    .find((id) => id !== String(senderId));

  if (!providerId) {
    return;
  }

  const provider = await User.findById(providerId).select('role email isBanned').lean();
  if (!provider || provider.role !== 'provider' || provider.isBanned || !provider.email) {
    return;
  }

  const createdAt = messageCreatedAt ? new Date(messageCreatedAt) : new Date();
  const earlier = await hasEarlierCustomerMessage({
    customerId: sender._id,
    providerId: provider._id,
    messageId,
    messageCreatedAt: createdAt,
  });

  if (earlier) {
    return;
  }

  let claim;
  try {
    claim = await FirstContactEmail.create({
      customerId: sender._id,
      providerId: provider._id,
      conversationId,
      messageId,
      status: 'pending',
      idempotencyKey: `first-contact:${sender._id}:${provider._id}`,
      attemptCount: 0,
      claimedAt: new Date(),
      recoveryClosed: false,
      lockedUntil: null,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return;
    }
    throw error;
  }

  await deliverClaim(claim._id, new Date());
};

export const scheduleFirstContactEmail = (args) => {
  const job = processFirstContact(args)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });

  inflight.add(job);
  return job;
};

export const settleFirstContactJobs = () => Promise.all([...inflight]);

export const recoverFirstContactEmails = async (now = new Date()) => {
  await closeExpiredClaims(now);

  for (;;) {
    const claim = await FirstContactEmail.findOneAndUpdate(
      acquireFilter(now),
      acquireUpdate(now),
      { new: true, sort: { claimedAt: 1 } },
    );

    if (!claim) {
      return;
    }

    try {
      await finishSend(claim);
    } catch {
      logFailure();
      await FirstContactEmail.updateOne({ _id: claim._id }, { $set: { status: 'unknown', lockedUntil: null } });
    }
  }
};
