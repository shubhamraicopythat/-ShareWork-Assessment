import mongoose from 'mongoose';
import Conversation from '../models/Conversation.js';
import Gig from '../models/Gig.js';
import Message from '../models/Message.js';
import Project from '../models/Project.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { emitToConversation } from '../config/socketRegistry.js';
import { AppError } from '../utils/AppError.js';
import {
  toPublicUser,
  toSafeConversation,
  toSafeMessage,
  toSafeProjectHandoff,
} from '../utils/safeUser.js';
import { persistUploads } from './file.service.js';
import { scheduleFirstContactEmail } from './firstContactEmail.service.js';
import { assertAccountAvailable, moderateFieldGroup } from './leakage.service.js';
import { scheduleResumedConversationEmail } from './resumedConversationEmail.service.js';
import { providerApprovalHidden } from '../constants/providerApproval.js';
import { notifyUsers } from './notification.service.js';
import { sendMessageSchema } from '../validations/conversation.validation.js';
import { packagesForCategory } from '../constants/gigPackages.js';
import { TALENT_CATEGORY } from '../constants/talent.js';
import {
  agreementTotalPrice,
  applyAgreementTotals,
  hasPendingAddonRequests,
  projectAddonSnapshot,
} from '../utils/agreementPricing.js';

const toObjectId = (value) => new mongoose.Types.ObjectId(String(value));

const participantIds = (conversation) =>
  (conversation.participants ?? []).map((item) => String(item._id ?? item));

const assertParticipant = (conversation, userId) => {
  if (!participantIds(conversation).includes(String(userId))) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
};

/** Hire Tech Talent candidates never create agreements with customers. */
const conversationHasTalentProvider = async (conversation) => {
  const ids = participantIds(conversation);
  if (ids.length === 0) return false;

  const count = await ProviderProfile.countDocuments({
    userId: { $in: ids },
    categories: TALENT_CATEGORY,
  });

  return count > 0;
};

const loadConversation = async (conversationId) => {
  const conversation = await Conversation.findById(conversationId);

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  return conversation;
};

export const getConversationForParticipant = async (conversationId, userId) => {
  const conversation = await loadConversation(conversationId);
  assertParticipant(conversation, userId);
  return conversation;
};

// One thread per customer-provider pair, including chats opened from different gigs.
// Reuse the oldest document. Do not write a new gigId onto it: agreement prices stay
// tied to the gig already stored on that thread.
const findExistingConversation = async (customerId, providerId) => {
  return Conversation.findOne({
    participants: { $all: [toObjectId(customerId), toObjectId(providerId)], $size: 2 },
  }).sort({ createdAt: 1, _id: 1 });
};

const otherParticipantIds = (conversation, userId) =>
  participantIds(conversation).filter((id) => id !== String(userId));

const emailArgs = (conversation, message, senderId) => ({
  conversationId: conversation._id,
  messageId: message._id,
  messageCreatedAt: message.createdAt,
  senderId,
});

const incrementUnread = (conversationId, recipientIds) => {
  if (recipientIds.length === 0) {
    return {};
  }

  const inc = {};
  for (const id of recipientIds) {
    inc[`unreadCount.${id}`] = 1;
  }

  return Conversation.updateOne({ _id: conversationId }, { $inc: inc });
};

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Unread map is keyed by participant id. Summing it gives the number of messages
// still waiting to be read (2-participant threads count each message once).
export const unreadTotal = (unreadCount) => {
  if (!unreadCount) {
    return 0;
  }

  const values =
    unreadCount instanceof Map ? [...unreadCount.values()] : Object.values(unreadCount ?? {});

  return values.reduce((sum, value) => sum + (Number(value) || 0), 0);
};

// Admin inbox: every conversation on the platform, newest activity first.
export const listConversationsForAdmin = async ({ page = 1, limit = 20, q = '' } = {}) => {
  const search = String(q ?? '').trim();
  const filter = {};

  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    const users = await User.find({ $or: [{ name: pattern }, { email: pattern }] })
      .select('_id')
      .lean();
    filter.$or = [
      { participants: { $in: users.map((user) => user._id) } },
      { lastMessage: pattern },
    ];
  }

  const skip = (page - 1) * limit;
  const [conversations, total] = await Promise.all([
    Conversation.find(filter)
      .populate({ path: 'participants', select: 'name avatar role isVerified isOnline' })
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Conversation.countDocuments(filter),
  ]);

  return {
    conversations: conversations.map((conversation) => ({
      ...toSafeConversation(conversation),
      unread: unreadTotal(conversation.unreadCount),
    })),
    total,
    page,
    pageSize: limit,
  };
};

// Platform-wide unread message count shown on the admin bell and sidebar.
export const getUnreadMessageTotal = async () => {
  const [result] = await Conversation.aggregate([
    {
      $project: {
        unread: {
          $sum: {
            $map: {
              input: { $objectToArray: { $ifNull: ['$unreadCount', {}] } },
              in: '$$this.v',
            },
          },
        },
      },
    },
    { $group: { _id: null, unread: { $sum: '$unread' } } },
  ]);

  return { unreadCount: Number(result?.unread ?? 0) };
};

export const listConversations = async (userId) => {
  const conversations = await Conversation.find({ participants: toObjectId(userId) })
    .populate({ path: 'participants', select: 'name avatar role isVerified isOnline' })
    .sort({ lastMessageAt: -1, _id: -1 })
    .lean();

  return {
    conversations: conversations.map(toSafeConversation),
  };
};

export const createConversation = async (requester, { providerId, gigId }) => {
  if (requester.role !== 'customer') {
    throw new AppError('Only a customer can start a conversation', HTTP_STATUS.FORBIDDEN);
  }

  if (String(requester.id) === String(providerId)) {
    throw new AppError('Invalid provider', HTTP_STATUS.BAD_REQUEST);
  }

  const provider = await User.findById(providerId);

  if (
    !provider ||
    provider.role !== 'provider' ||
    provider.isBanned ||
    providerApprovalHidden(provider) ||
    provider.moderationStatus === 'temporary_hold' ||
    provider.moderationStatus === 'permanent_block'
  ) {
    throw new AppError('Provider not found', HTTP_STATUS.NOT_FOUND);
  }

  if (gigId) {
    const gig = await Gig.findById(gigId);
    if (!gig || String(gig.providerId) !== String(providerId)) {
      throw new AppError('Gig does not belong to this provider', HTTP_STATUS.BAD_REQUEST);
    }
  }

  const existing = await findExistingConversation(requester.id, providerId);
  if (existing) {
    const populated = await Conversation.findById(existing._id)
      .populate({ path: 'participants', select: 'name avatar role isVerified isOnline' })
      .lean();
    return { conversation: toSafeConversation(populated) };
  }

  const created = await Conversation.create({
    participants: [requester.id, providerId],
    ...(gigId ? { gigId } : {}),
    lastMessageAt: new Date(),
    unreadCount: {},
  });

  const populated = await Conversation.findById(created._id)
    .populate({ path: 'participants', select: 'name avatar role isVerified isOnline' })
    .lean();

  return { conversation: toSafeConversation(populated) };
};

const loadChapterMessages = async (conversationId, marker, before, limit) => {
  const prevMarker = await Message.findOne({
    conversationId,
    type: 'agreement_done',
    $or: [
      { createdAt: { $lt: marker.createdAt } },
      { createdAt: marker.createdAt, _id: { $lt: marker._id } },
    ],
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const rangeConditions = [
    {
      $or: [
        { createdAt: { $lt: marker.createdAt } },
        { createdAt: marker.createdAt, _id: { $lte: marker._id } },
      ],
    },
  ];

  if (prevMarker) {
    rangeConditions.push({
      $or: [
        { createdAt: { $gt: prevMarker.createdAt } },
        { createdAt: prevMarker.createdAt, _id: { $gt: prevMarker._id } },
      ],
    });
  }

  if (before) {
    const cursorMsg = await Message.findById(before).lean();
    if (cursorMsg) {
      rangeConditions.push({
        $or: [
          { createdAt: { $lt: cursorMsg.createdAt } },
          { createdAt: cursorMsg.createdAt, _id: { $lt: cursorMsg._id } },
        ],
      });
    }
  }

  const filter = {
    conversationId: toObjectId(conversationId),
    $and: rangeConditions,
  };

  const queryLimit = Math.min(Number(limit) || 50, 100);
  const rawMessages = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(queryLimit + 1)
    .lean();

  const hasOlder = rawMessages.length > queryLimit;
  const messagesSlice = hasOlder ? rawMessages.slice(0, queryLimit) : rawMessages;
  messagesSlice.reverse();

  return {
    chapter: String(marker.agreementId ?? marker._id),
    messages: messagesSlice.map(toSafeMessage),
    hasOlder,
    nextCursor: hasOlder && messagesSlice.length > 0 ? String(messagesSlice[0]._id) : null,
  };
};

export const listMessages = async (
  userId,
  conversationId,
  { page = 1, limit = 50, agreementId, before } = {},
) => {
  await getConversationForParticipant(conversationId, userId);

  // Chapter filtering
  if (agreementId && agreementId !== 'current') {
    let marker = await Message.findOne({
      conversationId: toObjectId(conversationId),
      type: 'agreement_done',
      agreementId: toObjectId(agreementId),
    }).lean();

    if (!marker) {
      const agreementMsg = await Message.findById(agreementId).lean();
      const num = agreementMsg?.agreementData?.agreementNumber;
      if (num) {
        marker = await Message.findOne({
          conversationId: toObjectId(conversationId),
          type: 'agreement_done',
          agreementNumber: num,
        }).lean();
      }
    }

    if (!marker) {
      throw new AppError('Agreement chapter not found', HTTP_STATUS.NOT_FOUND);
    }

    const chapterResult = await loadChapterMessages(conversationId, marker, before, limit);
    return {
      ...chapterResult,
      page,
      total: chapterResult.messages.length,
    };
  }

  // Current chat: messages after the last agreement_done marker (or all if none completed)
  const lastMarker = await Message.findOne({
    conversationId: toObjectId(conversationId),
    type: 'agreement_done',
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const filter = { conversationId: toObjectId(conversationId) };
  const conditions = [];

  if (lastMarker) {
    conditions.push({
      $or: [
        { createdAt: { $gt: lastMarker.createdAt } },
        { createdAt: lastMarker.createdAt, _id: { $gt: lastMarker._id } },
      ],
    });
  }

  if (before) {
    const cursorMsg = await Message.findById(before).lean();
    if (cursorMsg) {
      conditions.push({
        $or: [
          { createdAt: { $lt: cursorMsg.createdAt } },
          { createdAt: cursorMsg.createdAt, _id: { $lt: cursorMsg._id } },
        ],
      });
    }
  }

  if (conditions.length > 0) {
    filter.$and = conditions;
  }

  const queryLimit = Math.min(Number(limit) || 50, 100);
  const rawMessages = await Message.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(queryLimit + 1)
    .lean();

  const hasOlder = rawMessages.length > queryLimit;
  const messagesSlice = hasOlder ? rawMessages.slice(0, queryLimit) : rawMessages;
  messagesSlice.reverse();

  await Conversation.updateOne(
    { _id: conversationId },
    { $set: { [`unreadCount.${userId}`]: 0 } },
  );

  return {
    chapter: 'current',
    messages: messagesSlice.map(toSafeMessage),
    hasOlder,
    nextCursor: hasOlder && messagesSlice.length > 0 ? String(messagesSlice[0]._id) : null,
    page,
    total: messagesSlice.length,
  };
};

// Explicit read marker. The transcript GET also clears unread (legacy path), but an
// open thread needs to keep clearing messages that arrive while it is on screen, so
// the client can mark the thread read without re-fetching the transcript.
// Idempotent: marking a thread read twice never changes a count.
export const markConversationRead = async (userId, conversationId) => {
  const conversation = await getConversationForParticipant(conversationId, userId);
  const key = String(userId);
  const previous =
    conversation.unreadCount instanceof Map
      ? conversation.unreadCount.get(key)
      : conversation.unreadCount?.[key];

  await Conversation.updateOne({ _id: conversation._id }, { $set: { [`unreadCount.${key}`]: 0 } });

  return {
    conversationId: String(conversation._id),
    unreadCount: 0,
    cleared: Number(previous ?? 0),
  };
};

// Admin transcript view: any conversation can be read, and reading it must not
// clear either participant's unread count.
export const listMessagesForAdmin = async (conversationId, { page = 1, limit = 50 } = {}) => {
  const conversation = await Conversation.findById(conversationId)
    .populate({ path: 'participants', select: 'name avatar role isVerified isOnline' })
    .lean();

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  const filter = { conversationId: toObjectId(conversationId) };
  const skip = (page - 1) * limit;

  const [messages, total] = await Promise.all([
    Message.find(filter).sort({ createdAt: 1, _id: 1 }).skip(skip).limit(limit).lean(),
    Message.countDocuments(filter),
  ]);

  return {
    conversation: toSafeConversation(conversation),
    messages: messages.map(toSafeMessage),
    page,
    total,
  };
};

export const sendMessage = async (userId, conversationId, payload, uploadedFile) => {
  const { type, content } = sendMessageSchema.parse(payload);
  const sender = await User.findById(userId).select('role isBanned name email moderationStatus');
  if (!sender) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
  assertAccountAvailable(sender);
  const conversation = await getConversationForParticipant(conversationId, userId);

  if (type === 'file' && !uploadedFile) {
    throw new AppError('File messages require an uploaded file', HTTP_STATUS.BAD_REQUEST);
  }

  if (type === 'text' && uploadedFile) {
    throw new AppError('Text messages cannot include a file', HTTP_STATUS.BAD_REQUEST);
  }

  // Caption and filename only. Binary attachment bytes are not scanned.
  const texts = [content];
  if (uploadedFile?.originalname && uploadedFile.originalname !== content) {
    texts.push(uploadedFile.originalname);
  }
  const maskedTexts = await moderateFieldGroup({ sender, conversation, values: texts });
  if (conversation.isBlocked) {
    throw new AppError('Conversation is blocked', HTTP_STATUS.FORBIDDEN, {
      code: 'CONVERSATION_BLOCKED',
      conversationBlocked: true,
    });
  }
  const savedContent = maskedTexts[0];
  const contentMasked = savedContent !== content;
  if (uploadedFile?.originalname) {
    uploadedFile.originalname =
      uploadedFile.originalname === content ? savedContent : maskedTexts[1] || uploadedFile.originalname;
  }

  let fileRef = null;
  if (uploadedFile) {
    const stored = await persistUploads({
      files: [uploadedFile],
      ownerId: userId,
      kind: 'attachment',
      conversationId: conversation._id,
    });
    fileRef = stored[0];
  }

  const fileFields = fileRef
    ? {
        fileId: fileRef.fileId,
        fileName: fileRef.originalName,
        fileMimeType: fileRef.mimeType,
        fileSize: fileRef.size,
      }
    : {};

  const message = await Message.create({
    conversationId,
    senderId: userId,
    type,
    content: savedContent,
    isMasked: contentMasked,
    ...fileFields,
  });

  scheduleResumedConversationEmail(emailArgs(conversation, message, userId));
  conversation.lastMessage = savedContent;
  conversation.lastMessageAt = new Date();
  await conversation.save();
  await incrementUnread(conversation._id, otherParticipantIds(conversation, userId));

  const safeMessage = toSafeMessage(message);
  emitToConversation(conversationId, 'new_message', safeMessage);
  scheduleFirstContactEmail(emailArgs(conversation, message, userId));
  return { message: safeMessage };
};

export const hasActiveAgreement = async (conversationId) => {
  const activeAgreementMsg = await Message.findOne({
    conversationId: toObjectId(conversationId),
    type: 'system_agreement',
    'agreementData.status': { $in: ['pending', 'approved'] },
  }).lean();

  if (activeAgreementMsg) return true;

  const activeProject = await Project.findOne({
    conversationId: toObjectId(conversationId),
    status: { $nin: ['completed', 'cancelled'] },
  }).lean();

  return Boolean(activeProject);
};

export const getNextAgreementNumber = async (conversationId) => {
  const agreements = await Message.find({
    conversationId: toObjectId(conversationId),
    type: 'system_agreement',
  })
    .select('agreementData.agreementNumber')
    .lean();

  if (!agreements || agreements.length === 0) {
    return 1;
  }

  const numbers = agreements
    .map((msg) => Number(msg.agreementData?.agreementNumber ?? 1))
    .filter((n) => !isNaN(n) && n > 0);

  return numbers.length > 0 ? Math.max(...numbers) + 1 : 1;
};

export const createAgreement = async (user, conversationId, payload) => {
  if (user.role !== 'provider') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const sender = await User.findById(user.id).select('role isBanned name email moderationStatus');
  if (!sender) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
  assertAccountAvailable(sender);
  const conversation = await getConversationForParticipant(conversationId, user.id);

  if (await conversationHasTalentProvider(conversation)) {
    throw new AppError(
      'Agreements are not available for Hire Tech Talent candidates.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  if (await hasActiveAgreement(conversationId)) {
    throw new AppError(
      'An agreement is already active in this conversation. Complete or cancel it before creating a new one.',
      HTTP_STATUS.BAD_REQUEST,
      { code: 'ACTIVE_AGREEMENT_EXISTS' },
    );
  }

  // Agreements are priced from the provider's own packages: the fixed price of the
  // category on their profile, or any package they listed on a gig.
  const [providerProfile, providerGigs] = await Promise.all([
    ProviderProfile.findOne({ userId: user.id }).select('categories').lean(),
    Gig.find({ providerId: user.id }).select('category packages.fixedPrice').lean(),
  ]);
  const allowedPrices = new Set();
  for (const gig of providerGigs) {
    if (gig.category) allowedPrices.add(packagesForCategory(gig.category)['Fixed price']);
    for (const pkg of gig.packages ?? []) {
      if (Number.isFinite(pkg.fixedPrice)) allowedPrices.add(pkg.fixedPrice);
    }
  }
  const profileCategory = providerProfile?.categories?.[0];
  if (profileCategory) allowedPrices.add(packagesForCategory(profileCategory)['Fixed price']);
  if (allowedPrices.size > 0 && !allowedPrices.has(payload.fixedPrice)) {
    throw new AppError(
      `fixedPrice must match one of your package prices: ${[...allowedPrices]
        .sort((a, b) => a - b)
        .join(', ')}`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  const agreementValues = [
    payload.title,
    payload.scope,
    payload.terms || '',
    ...(payload.deliverables ?? []),
  ];
  const moderatedValues = await moderateFieldGroup({ sender, conversation, values: agreementValues });
  if (conversation.isBlocked) {
    throw new AppError('Conversation is blocked', HTTP_STATUS.FORBIDDEN, {
      code: 'CONVERSATION_BLOCKED',
      conversationBlocked: true,
    });
  }
  const [title, scope, terms, ...deliverables] = moderatedValues;
  const agreementFields = {
    title,
    scope,
    terms,
    deliverables,
  };

  const agreementNumber = await getNextAgreementNumber(conversationId);

  const message = await Message.create({
    conversationId,
    senderId: user.id,
    type: 'system_agreement',
    content: `Agreement: ${agreementFields.title} - ₹${payload.fixedPrice}`,
    agreementData: {
      agreementNumber,
      title: agreementFields.title,
      scope: agreementFields.scope,
      deliverables: agreementFields.deliverables,
      fixedPrice: payload.fixedPrice,
      addons: [],
      addonTotal: 0,
      totalPrice: payload.fixedPrice,
      timelineDays: payload.timelineDays,
      revisions: payload.revisions,
      terms: agreementFields.terms,
      status: 'pending',
    },
  });

  conversation.lastMessage = message.content;
  conversation.lastMessageAt = new Date();
  await conversation.save();

  const safeMessage = toSafeMessage(message);
  emitToConversation(conversationId, 'agreement_created', safeMessage);
  await notifyUsers(otherParticipantIds(conversation, user.id), {
    type: 'agreement',
    title: 'New agreement',
    message: `Agreement proposed: ${agreementFields.title}`,
    link: `/conversations/${conversationId}`,
  });
  return { message: safeMessage };
};

const loadAgreementMessage = async (conversationId, agreementId) => {
  const message = await Message.findById(agreementId);

  if (
    !message ||
    String(message.conversationId) !== String(conversationId) ||
    message.type !== 'system_agreement'
  ) {
    throw new AppError('Agreement not found', HTTP_STATUS.NOT_FOUND);
  }

  return message;
};

export const completeAgreement = async (user, conversationId, agreementId) => {
  if (user.role !== 'provider') {
    throw new AppError('Forbidden: Only the agreement provider can mark it done', HTTP_STATUS.FORBIDDEN);
  }

  const conversation = await getConversationForParticipant(conversationId, user.id);
  const message = await loadAgreementMessage(conversationId, agreementId);

  if (String(message.senderId) !== String(user.id)) {
    throw new AppError('Forbidden: Only the agreement provider can mark it done', HTTP_STATUS.FORBIDDEN);
  }

  const currentStatus = message.agreementData?.status;
  if (currentStatus === 'completed') {
    throw new AppError('Agreement is already completed and cannot be reopened', HTTP_STATUS.BAD_REQUEST);
  }

  if (currentStatus !== 'approved') {
    throw new AppError('Agreement must be approved and in progress to mark as done', HTTP_STATUS.BAD_REQUEST);
  }

  const completedAt = new Date();
  const agreementNumber = message.agreementData.agreementNumber ?? 1;

  // Also complete corresponding project if found, after verifying payment
  let project = await Project.findOne({
    $or: [
      { agreementId: message._id },
      { conversationId: toObjectId(conversationId), agreementNumber },
      { conversationId: toObjectId(conversationId), status: { $nin: ['completed', 'cancelled'] } },
    ],
  });

  if (project) {
    const isPaid =
      project.escrow?.status === 'locked' ||
      project.escrow?.status === 'funded' ||
      project.escrow?.status === 'released' ||
      project.status === 'in_progress' ||
      project.status === 'delivered';

    if (!isPaid) {
      throw new AppError(
        'Payment must be completed by the customer before marking the agreement as done',
        HTTP_STATUS.BAD_REQUEST,
      );
    }
  }

  message.agreementData.status = 'completed';
  message.agreementData.completedAt = completedAt;
  await message.save();

  if (project && project.status !== 'completed' && project.status !== 'cancelled') {
    project.status = 'completed';
    project.completedAt = completedAt;
    project.agreementNumber = agreementNumber;
    project.agreementId = message._id;
    await project.save();
  }

  const markerMessage = await Message.create({
    conversationId,
    senderId: user.id,
    type: 'agreement_done',
    content: `Agreement ${agreementNumber} completed`,
    agreementId: message._id,
    agreementNumber,
  });

  conversation.lastMessage = markerMessage.content;
  conversation.lastMessageAt = completedAt;
  await conversation.save();

  const safeMarker = toSafeMessage(markerMessage);
  const safeAgreement = toSafeMessage(message);

  emitToConversation(conversationId, 'agreement_completed', {
    conversationId: String(conversationId),
    agreementId: String(message._id),
    agreementNumber,
    markerMessage: safeMarker,
  });
  emitToConversation(conversationId, 'new_message', safeMarker);

  await notifyUsers(otherParticipantIds(conversation, user.id), {
    type: 'agreement',
    title: 'Agreement completed',
    message: `Agreement ${agreementNumber} marked as done by provider`,
    link: `/conversations/${conversationId}`,
  });

  return {
    agreement: safeAgreement,
    markerMessage: safeMarker,
  };
};

export const listConversationAgreements = async (userId, conversationId) => {
  const conversation = await getConversationForParticipant(conversationId, userId);

  const [agreementMessages, markers, activeProject] = await Promise.all([
    Message.find({
      conversationId: toObjectId(conversationId),
      type: 'system_agreement',
    })
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    Message.find({
      conversationId: toObjectId(conversationId),
      type: 'agreement_done',
    })
      .select('agreementId agreementNumber createdAt')
      .lean(),
    Project.findOne({
      conversationId: toObjectId(conversationId),
      status: { $nin: ['completed', 'cancelled'] },
    }).lean(),
  ]);

  const markerByAgreementId = new Map(
    markers
      .filter((m) => m.agreementId)
      .map((m) => [String(m.agreementId), m]),
  );

  const markerByNumber = new Map(
    markers
      .filter((m) => m.agreementNumber)
      .map((m) => [m.agreementNumber, m]),
  );

  const agreements = agreementMessages.map((msg) => {
    const agreement = msg.agreementData ?? {};
    const agreementId = String(msg._id);
    const agreementNum = agreement.agreementNumber ?? 1;
    const marker = markerByAgreementId.get(agreementId) || markerByNumber.get(agreementNum);
    const isDone = agreement.status === 'completed' || Boolean(marker);

    return {
      id: agreementId,
      agreementNumber: agreementNum,
      title: agreement.title || 'Agreement',
      fixedPrice: agreement.totalPrice ?? agreement.fixedPrice ?? 0,
      status: agreement.status ?? 'pending',
      completedAt: agreement.completedAt ?? marker?.createdAt ?? null,
      createdAt: msg.createdAt,
      hasChapter: isDone,
    };
  });

  const hasActive =
    agreements.some((a) => a.status === 'pending' || a.status === 'approved') ||
    Boolean(activeProject);

  const activeAgreement =
    agreements.find((a) => a.status === 'pending' || a.status === 'approved') ?? null;

  const talentConversation = await conversationHasTalentProvider(conversation);

  return {
    agreements,
    activeAgreement,
    canCreateAgreement: !hasActive && !talentConversation,
  };
};

export const approveAgreement = async (user, conversationId, agreementId) => {
  if (user.role !== 'customer') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const conversation = await getConversationForParticipant(conversationId, user.id);
  const message = await loadAgreementMessage(conversationId, agreementId);

  if (message.agreementData?.status !== 'pending') {
    throw new AppError('Agreement is already finalized', HTTP_STATUS.BAD_REQUEST);
  }

  // Both sides must be on the same terms: every requested add-on needs a provider decision first.
  if (hasPendingAddonRequests(message.agreementData)) {
    throw new AppError(
      'Approve or reject the pending add-on requests before confirming the agreement',
      HTTP_STATUS.BAD_REQUEST,
      { code: 'ADDON_REQUESTS_PENDING' },
    );
  }

  const providerId = otherParticipantIds(conversation, user.id)[0];
  if (!providerId || String(message.senderId) !== String(providerId)) {
    throw new AppError('Agreement not found', HTTP_STATUS.NOT_FOUND);
  }

  applyAgreementTotals(message.agreementData);
  const totalPrice = agreementTotalPrice(message.agreementData);

  message.agreementData.status = 'approved';
  message.agreementData.approvedAt = new Date();
  await message.save();

  const timelineDays = message.agreementData.timelineDays;
  const project = await Project.create({
    customerId: user.id,
    providerId,
    gigId: conversation.gigId,
    conversationId,
    title: message.agreementData.title,
    scope: message.agreementData.scope,
    deliverables: message.agreementData.deliverables,
    basePrice: message.agreementData.fixedPrice,
    addons: projectAddonSnapshot(message.agreementData.addons),
    fixedPrice: totalPrice,
    timelineDays,
    revisionsAllowed: message.agreementData.revisions,
    status: 'agreement_pending',
    agreementNumber: message.agreementData.agreementNumber ?? 1,
    agreementId: message._id,
    deadline: new Date(Date.now() + timelineDays * 24 * 60 * 60 * 1000),
    escrow: {
      amount: totalPrice,
      status: 'pending',
    },
  });

  message.agreementData.projectId = project._id;
  await message.save();

  conversation.escrowStatus = 'pending';
  await conversation.save();

  const safeMessage = toSafeMessage(message);
  emitToConversation(conversationId, 'new_message', safeMessage);
  await notifyUsers([providerId, user.id], {
    type: 'agreement',
    title: 'Project created',
    message: `Agreement approved: ${project.title}`,
    link: `/projects/${project._id}`,
  });

  return {
    project: toSafeProjectHandoff(project),
    message: safeMessage,
  };
};

export const rejectAgreement = async (user, conversationId, agreementId, { reason }) => {
  if (user.role !== 'customer') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const conversation = await getConversationForParticipant(conversationId, user.id);
  const message = await loadAgreementMessage(conversationId, agreementId);

  if (message.agreementData?.status !== 'pending') {
    throw new AppError('Agreement is already finalized', HTTP_STATUS.BAD_REQUEST);
  }

  message.agreementData.status = 'rejected';
  message.agreementData.rejectedAt = new Date();
  await message.save();

  await Conversation.updateOne(
    { _id: conversationId },
    {
      $set: {
        lastMessage: `Agreement rejected: ${reason}`,
        lastMessageAt: new Date(),
      },
    },
  );

  const safeMessage = toSafeMessage(message);
  emitToConversation(conversationId, 'new_message', safeMessage);
  await notifyUsers(otherParticipantIds(conversation, user.id), {
    type: 'agreement',
    title: 'Agreement rejected',
    message: reason,
    link: `/conversations/${conversationId}`,
  });

  return {
    message: safeMessage,
    reason,
  };
};

export const toPublicParticipant = toPublicUser;
