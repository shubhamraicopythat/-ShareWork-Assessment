import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import ResumedConversationEmail from '../models/ResumedConversationEmail.js';
import User from '../models/User.js';
import { sendResumedConversationEmail } from './mail.service.js';

/** Resend replays the same Idempotency-Key for 24 hours. */
export const RESUMED_IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;
export const RESUMED_INACTIVITY_MS = 30 * 60 * 1000;

const RECOVERY_LEASE_MS = 2 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 2;
const CLAIM_INSERT_ATTEMPTS = 3;
const CHAT_MESSAGE_TYPES = new Set(['text', 'file']);
const TRANSIENT_DB_CODES = new Set([6, 7, 89, 91, 189, 9001, 10107, 11600, 11602]);

const inflight = new Set();

const participantId = (value) => String(value?._id ?? value);

const logFailure = () => {
  console.error('Resumed-conversation email failed');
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

const loadExistingClaim = (fields) =>
  ResumedConversationEmail.findOne({
    $or: [
      { conversationId: fields.conversationId, anchorMessageId: fields.anchorMessageId },
      { idempotencyKey: fields.idempotencyKey },
    ],
  });

const insertClaim = async (fields) => {
  let lastError;
  for (let attempt = 1; attempt <= CLAIM_INSERT_ATTEMPTS; attempt += 1) {
    try {
      return await ResumedConversationEmail.create(fields);
    } catch (error) {
      if (errorCode(error) === 11000) {
        const existing = await loadExistingClaim(fields);
        if (existing) {
          return existing;
        }
        console.error('Resumed-conversation duplicate claim was not found');
        return null;
      }
      lastError = error;
      if (!transientDbError(error) || attempt === CLAIM_INSERT_ATTEMPTS) {
        throw error;
      }
      console.error('Resumed-conversation claim insert retry');
      await pause(25 * attempt);
    }
  }
  throw lastError;
};

export const isResumedInactivity = (anchorCreatedAt, triggerCreatedAt) => {
  const gap = new Date(triggerCreatedAt).getTime() - new Date(anchorCreatedAt).getTime();
  return Number.isFinite(gap) && gap >= RESUMED_INACTIVITY_MS;
};

export const resumedIdempotencyKey = (conversationId, anchorMessageId) =>
  `resumed:${conversationId}:${anchorMessageId}`;

const acquireFilter = (now) => ({
  status: { $in: ['pending', 'failed', 'unknown'] },
  recoveryClosed: false,
  claimedAt: { $gte: new Date(now.getTime() - RESUMED_IDEMPOTENCY_WINDOW_MS) },
  attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
});

const acquireUpdate = (now) => ({
  $set: { lockedUntil: new Date(now.getTime() + RECOVERY_LEASE_MS) },
  $inc: { attemptCount: 1 },
});

const closeExpiredClaims = (now) =>
  ResumedConversationEmail.updateMany(
    {
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: false,
      claimedAt: { $lt: new Date(now.getTime() - RESUMED_IDEMPOTENCY_WINDOW_MS) },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

const eligibleRecipient = (conversation, claim, recipient) => {
  const ids = (conversation?.participants ?? []).map(participantId);
  return (
    ids.includes(String(claim.recipientId)) &&
    ids.includes(String(claim.senderId)) &&
    String(claim.recipientId) !== String(claim.senderId) &&
    Boolean(recipient?.email) &&
    !recipient.isBanned &&
    (recipient.role === 'customer' || recipient.role === 'provider')
  );
};

const finishSend = async (claim) => {
  const [conversation, recipient] = await Promise.all([
    Conversation.findById(claim.conversationId).select('participants').lean(),
    User.findById(claim.recipientId).select('email role isBanned').lean(),
  ]);

  if (!eligibleRecipient(conversation, claim, recipient)) {
    await ResumedConversationEmail.updateOne(
      { _id: claim._id },
      { $set: { status: 'failed', lockedUntil: null } },
    );
    return;
  }

  const result = await sendResumedConversationEmail({
    to: recipient.email,
    conversationId: claim.conversationId,
    idempotencyKey: claim.idempotencyKey,
    role: recipient.role,
  });

  await ResumedConversationEmail.updateOne(
    { _id: claim._id },
    {
      $set: {
        status: result.outcome,
        resendMessageId: result.id || '',
        lockedUntil: null,
      },
    },
  );
};

const deliverClaim = async (id, now) => {
  const claim = await ResumedConversationEmail.findOneAndUpdate(
    { _id: id, ...acquireFilter(now) },
    acquireUpdate(now),
    { new: true },
  );

  if (!claim) {
    return;
  }

  await finishSend(claim);
};

const previousMessage = (conversationId, message) =>
  Message.findOne({
    conversationId,
    $or: [
      { createdAt: { $lt: message.createdAt } },
      { createdAt: message.createdAt, _id: { $lt: message._id } },
    ],
  })
    .sort({ createdAt: -1, _id: -1 })
    .select('_id createdAt')
    .lean();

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

export const processResumedConversation = async ({ conversationId, messageId, senderId }) => {
  const message = await Message.findById(messageId).select('conversationId senderId createdAt type').lean();
  if (!message || String(message.conversationId) !== String(conversationId)) {
    return;
  }

  if (String(message.senderId) !== String(senderId) || !CHAT_MESSAGE_TYPES.has(message.type)) {
    return;
  }

  const sender = await User.findById(senderId).select('role isBanned').lean();
  if (!sender || sender.isBanned || (sender.role !== 'customer' && sender.role !== 'provider')) {
    return;
  }

  const conversation = await Conversation.findById(message.conversationId).select('participants').lean();
  if (!conversation) {
    return;
  }

  const participantIds = (conversation.participants ?? []).map(participantId);
  if (!participantIds.includes(String(senderId))) {
    return;
  }

  const recipientId = participantIds.find((id) => id !== String(senderId));
  if (!recipientId) {
    return;
  }

  const anchor = await previousMessage(message.conversationId, message);
  if (!anchor || !isResumedInactivity(anchor.createdAt, message.createdAt)) {
    return;
  }

  const recipient = await User.findById(recipientId).select('role email isBanned').lean();
  if (
    !recipient?.email ||
    recipient.isBanned ||
    (recipient.role !== 'customer' && recipient.role !== 'provider')
  ) {
    return;
  }

  if (sender.role === 'customer' && recipient.role === 'provider') {
    const earlier = await hasEarlierCustomerMessage({
      customerId: sender._id,
      providerId: recipient._id,
      messageId: message._id,
      messageCreatedAt: message.createdAt,
    });
    if (!earlier) {
      return;
    }
  }

  const claim = await insertClaim({
    conversationId: message.conversationId,
    anchorMessageId: anchor._id,
    triggerMessageId: message._id,
    senderId: sender._id,
    recipientId: recipient._id,
    status: 'pending',
    idempotencyKey: resumedIdempotencyKey(message.conversationId, anchor._id),
    attemptCount: 0,
    claimedAt: new Date(),
    recoveryClosed: false,
    lockedUntil: null,
  });

  if (!claim) {
    return;
  }

  await deliverClaim(claim._id, new Date());
};

export const scheduleResumedConversationEmail = (args) => {
  const job = processResumedConversation(args)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });

  inflight.add(job);
  return job;
};

export const settleResumedConversationJobs = () => Promise.all([...inflight]);

export const replayRecentResumedMessages = async (now = new Date()) => {
  const since = new Date(now.getTime() - RESUMED_IDEMPOTENCY_WINDOW_MS);
  const messages = await Message.find({
    type: { $in: ['text', 'file'] },
    createdAt: { $gte: since },
  })
    .select('_id conversationId senderId')
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  for (const message of messages) {
    try {
      await processResumedConversation({
        conversationId: message.conversationId,
        messageId: message._id,
        senderId: message.senderId,
      });
    } catch {
      console.error('Resumed-conversation startup replay failed');
    }
  }
};

export const recoverResumedConversationEmails = async (now = new Date()) => {
  await closeExpiredClaims(now);

  for (;;) {
    const claim = await ResumedConversationEmail.findOneAndUpdate(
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
      await ResumedConversationEmail.updateOne(
        { _id: claim._id },
        { $set: { status: 'unknown', lockedUntil: null } },
      );
    }
  }
};
