import Conversation from '../models/Conversation.js';
import Gig from '../models/Gig.js';
import Message from '../models/Message.js';
import ProviderAddon from '../models/ProviderAddon.js';
import User from '../models/User.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { emitToConversation } from '../config/socketRegistry.js';
import { AppError } from '../utils/AppError.js';
import { toSafeMessage } from '../utils/safeUser.js';
import { addonLineTotal, applyAgreementTotals } from '../utils/agreementPricing.js';
import { addonAllowsQuantity } from '../utils/addonQuantity.js';
import { assertAccountAvailable, moderateFieldGroup } from './leakage.service.js';
import { notifyUsers } from './notification.service.js';
import { listRequestableAddons } from './providerAddon.service.js';

const pendingOnly = (agreementData) => {
  if (agreementData?.status !== 'pending') {
    throw new AppError(
      'The agreement is already finalized. Add-ons can only change while it is pending.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }
};

const serializeAddon = (addon) => ({
  id: String(addon._id),
  kind: addon.kind ?? 'catalog',
  addonId: addon.addonId ? String(addon.addonId) : null,
  name: addon.name,
  description: addon.description ?? '',
  price: addon.price,
  priceUnit: addon.priceUnit ?? 'one-time',
  quantity: addon.quantity ?? 1,
  lineTotal: addonLineTotal(addon),
  note: addon.note ?? '',
  status: addon.status ?? 'requested',
  requestedBy: addon.requestedBy ? String(addon.requestedBy) : null,
  decidedBy: addon.decidedBy ? String(addon.decidedBy) : null,
  decidedAt: addon.decidedAt ?? null,
  decisionNote: addon.decisionNote ?? '',
});

export const serializeAgreementAddons = (agreementData) => (agreementData?.addons ?? []).map(serializeAddon);

export const loadAgreementContext = async (conversationId, agreementId, userId) => {
  const conversation = await Conversation.findById(conversationId);

  if (!conversation) {
    throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  }

  const participantIds = (conversation.participants ?? []).map((item) => String(item._id ?? item));
  if (!participantIds.includes(String(userId))) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const message = await Message.findById(agreementId);

  if (
    !message ||
    String(message.conversationId) !== String(conversationId) ||
    message.type !== 'system_agreement'
  ) {
    throw new AppError('Agreement not found', HTTP_STATUS.NOT_FOUND);
  }

  return { conversation, message, participantIds };
};

/** The gig category drives which catalog add-ons the customer sees. */
const categoryForConversation = async (conversation) => {
  if (!conversation.gigId) {
    return null;
  }

  const gig = await Gig.findById(conversation.gigId).select('category').lean();
  return gig?.category ?? null;
};

const agreementSummary = (message) => {
  const agreement = message.agreementData ?? {};

  return {
    id: String(message._id),
    status: agreement.status ?? 'pending',
    basePrice: agreement.fixedPrice ?? 0,
    addonTotal: agreement.addonTotal ?? 0,
    totalPrice: agreement.totalPrice ?? agreement.fixedPrice ?? 0,
    addons: serializeAgreementAddons(agreement),
  };
};

export const listAgreementAddons = async (user, conversationId, agreementId) => {
  const { conversation, message } = await loadAgreementContext(conversationId, agreementId, user.id);
  const category = await categoryForConversation(conversation);
  const providerId = String(message.senderId);
  const available = await listRequestableAddons(providerId, category);
  const pending = message.agreementData?.status === 'pending';

  return {
    agreement: agreementSummary(message),
    available,
    category,
    canRequest: user.role === 'customer' && pending,
    canDecide: user.role === 'provider' && pending,
  };
};

const loadModeratedSender = async (user) => {
  const sender = await User.findById(user.id).select('role isBanned name email moderationStatus');

  if (!sender) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  assertAccountAvailable(sender);
  return sender;
};

const assertConversationOpen = (conversation) => {
  if (conversation.isBlocked) {
    throw new AppError('Conversation is blocked', HTTP_STATUS.FORBIDDEN, {
      code: 'CONVERSATION_BLOCKED',
      conversationBlocked: true,
    });
  }
};

const saveAgreementMessage = async (conversation, message, eventName, notification) => {
  applyAgreementTotals(message.agreementData);
  await message.save();

  conversation.lastMessage = message.content;
  conversation.lastMessageAt = new Date();
  await conversation.save();

  const safeMessage = toSafeMessage(message);
  emitToConversation(String(conversation._id), eventName, safeMessage);

  if (notification) {
    await notifyUsers(notification.recipients, notification.payload);
  }

  return { message: safeMessage, agreement: agreementSummary(message) };
};

const isDuplicateRequest = (agreementData, candidate) => {
  const name = candidate.name.trim().toLowerCase();

  return (agreementData.addons ?? []).some((item) => {
    if (item.status === 'withdrawn' || item.status === 'rejected') {
      return false;
    }
    if (candidate.addonId && item.addonId) {
      return String(item.addonId) === String(candidate.addonId);
    }
    return (item.name ?? '').trim().toLowerCase() === name;
  });
};

export const requestAgreementAddon = async (user, conversationId, agreementId, payload) => {
  if (user.role !== 'customer') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const { conversation, message } = await loadAgreementContext(conversationId, agreementId, user.id);
  pendingOnly(message.agreementData);
  assertConversationOpen(conversation);
  const sender = await loadModeratedSender(user);

  const providerId = String(message.senderId);
  let candidate;

  if (payload.addonId) {
    const addon = await ProviderAddon.findOne({
      _id: payload.addonId,
      providerId,
      isActive: true,
    }).lean();

    if (!addon) {
      throw new AppError('Add-on is not available for this provider', HTTP_STATUS.NOT_FOUND);
    }

    // One-off setups cannot be billed in multiples; only repeatable add-ons can.
    if ((payload.quantity ?? 1) > 1 && !addonAllowsQuantity(addon)) {
      throw new AppError(
        `${addon.name} is a one-off add-on, so it can only be requested once.`,
        HTTP_STATUS.BAD_REQUEST,
      );
    }

    candidate = {
      kind: 'catalog',
      addonId: addon._id,
      name: addon.name,
      description: addon.description ?? '',
      price: addon.price,
      priceUnit: addon.priceUnit ?? 'one-time',
      quantity: payload.quantity ?? 1,
      note: payload.note ?? '',
    };
  } else {
    const moderated = await moderateFieldGroup({
      sender,
      conversation,
      values: [payload.name, payload.description ?? '', payload.note ?? ''],
    });
    const [name, description, note] = moderated;
    candidate = {
      kind: 'custom',
      name,
      description,
      price: payload.price ?? 0,
      priceUnit: 'one-time',
      quantity: payload.quantity ?? 1,
      note,
    };
  }

  if (isDuplicateRequest(message.agreementData, candidate)) {
    throw new AppError('This add-on is already requested on the agreement', HTTP_STATUS.CONFLICT);
  }

  message.agreementData.addons = [...(message.agreementData.addons ?? []), {
    ...candidate,
    status: 'requested',
    requestedBy: user.id,
  }];

  return saveAgreementMessage(conversation, message, 'new_message', {
    recipients: [providerId],
    payload: {
      type: 'agreement',
      title: 'Add-on requested',
      message: `${candidate.name} (₹${candidate.price}) requested on an agreement`,
      link: `/conversations/${conversationId}`,
    },
  });
};

export const decideAgreementAddon = async (user, conversationId, agreementId, addonRequestId, payload) => {
  if (user.role !== 'provider') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const { conversation, message } = await loadAgreementContext(conversationId, agreementId, user.id);
  pendingOnly(message.agreementData);
  const sender = await loadModeratedSender(user);

  const addon = (message.agreementData.addons ?? []).find(
    (item) => String(item._id) === String(addonRequestId),
  );

  if (!addon) {
    throw new AppError('Add-on request not found', HTTP_STATUS.NOT_FOUND);
  }

  if (addon.status !== 'requested') {
    throw new AppError('This add-on request was already decided', HTTP_STATUS.BAD_REQUEST);
  }

  const [decisionNote] = await moderateFieldGroup({
    sender,
    conversation,
    values: [payload.note ?? ''],
  });
  const approved = payload.decision === 'approve';

  addon.status = approved ? 'approved' : 'rejected';
  addon.decidedBy = user.id;
  addon.decidedAt = new Date();
  addon.decisionNote = decisionNote ?? '';

  const customerId = (conversation.participants ?? [])
    .map((item) => String(item._id ?? item))
    .find((id) => id !== String(user.id));

  return saveAgreementMessage(conversation, message, 'new_message', {
    recipients: customerId ? [customerId] : [],
    payload: {
      type: 'agreement',
      title: approved ? 'Add-on approved' : 'Add-on rejected',
      message: `${addon.name} was ${approved ? 'approved' : 'rejected'}${decisionNote ? `: ${decisionNote}` : ''}`,
      link: `/conversations/${conversationId}`,
    },
  });
};

export const withdrawAgreementAddon = async (user, conversationId, agreementId, addonRequestId) => {
  if (user.role !== 'customer') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  const { conversation, message } = await loadAgreementContext(conversationId, agreementId, user.id);
  pendingOnly(message.agreementData);

  const addon = (message.agreementData.addons ?? []).find(
    (item) => String(item._id) === String(addonRequestId),
  );

  if (!addon) {
    throw new AppError('Add-on request not found', HTTP_STATUS.NOT_FOUND);
  }

  if (addon.status !== 'requested') {
    throw new AppError('Only pending add-on requests can be withdrawn', HTTP_STATUS.BAD_REQUEST);
  }

  addon.status = 'withdrawn';
  addon.decidedBy = user.id;
  addon.decidedAt = new Date();

  return saveAgreementMessage(conversation, message, 'new_message', null);
};
