import LeakageLog from '../models/LeakageLog.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { detectLeakage, maskAllLeakage, reasonCodeFor } from '../utils/leakageDetection.js';
import { commitQualifyingTexts } from './moderationCase.service.js';
import { SUPPORT_EMAIL } from './moderationPolicy.js';

const CONTACT_TYPES = new Set(['phone', 'email', 'upi', 'contact_link', 'contact_request', 'payment_request']);

export const inspectMessageContent = (content) => detectLeakage(content);

export const resolveLeakageAction = (detectedType) =>
  CONTACT_TYPES.has(detectedType) ? 'blocked' : 'masked';

export const blockedAccountMessage = () =>
  'Your account is blocked. This message was not sent. Sending it again will not succeed.';

export const heldAccountMessage = () =>
  `Your account is temporarily restricted while a chat safety review finishes. This is not a final decision. Contact ${SUPPORT_EMAIL}.`;

export const permanentAccountMessage = () =>
  `Your account is permanently blocked after a chat safety review. Contact ${SUPPORT_EMAIL}.`;

export const accountRestriction = (user) => {
  if (!user) return null;
  if (user.moderationStatus === 'permanent_block') {
    return {
      status: HTTP_STATUS.FORBIDDEN,
      message: permanentAccountMessage(),
      code: 'ACCOUNT_BLOCKED',
      accountBlocked: true,
      accountHeld: false,
    };
  }
  if (user.isBanned) {
    return {
      status: HTTP_STATUS.FORBIDDEN,
      message: blockedAccountMessage(),
      code: 'ACCOUNT_BLOCKED',
      accountBlocked: true,
      accountHeld: false,
    };
  }
  if (user.moderationStatus === 'temporary_hold') {
    return {
      status: HTTP_STATUS.FORBIDDEN,
      message: heldAccountMessage(),
      code: 'ACCOUNT_HELD',
      accountBlocked: false,
      accountHeld: true,
    };
  }
  return null;
};

export const accountIsRestricted = (user) => Boolean(accountRestriction(user));

export const assertAccountAvailable = (user) => {
  const restriction = accountRestriction(user);
  if (!restriction) return;
  throw new AppError(restriction.message, restriction.status, {
    code: restriction.code,
    accountBlocked: restriction.accountBlocked,
    accountHeld: restriction.accountHeld,
  });
};

const recordMasked = async ({ conversationId, senderId, leakage }) =>
  LeakageLog.create({
    conversationId,
    senderId,
    detectedType: leakage.detectedType,
    reasonCode: leakage.reasonCode || reasonCodeFor(leakage.detectedType),
    content: '',
    maskedContent: maskAllLeakage(leakage.maskedContent || ''),
    action: 'masked',
    deliveryBlocked: false,
    accountBlocked: false,
    source: 'automatic',
    violationType: '',
    ruleId: leakage.ruleId || 'general_link',
    confidence: 'none',
  });

const rejectionError = (outcome) => {
  if (outcome.roleConflict) {
    return new AppError('This message was not sent. The conversation is suspended.', HTTP_STATUS.BAD_REQUEST, {
      code: 'LEAKAGE_BLOCKED',
      conversationBlocked: true,
      accountBlocked: false,
      accountHeld: false,
    });
  }
  if (outcome.senderPermanent) {
    return new AppError(
      `This message was not sent. Your account is permanently blocked for sharing contact details. Contact ${SUPPORT_EMAIL}.`,
      HTTP_STATUS.BAD_REQUEST,
      {
        code: 'LEAKAGE_BLOCKED',
        conversationBlocked: true,
        accountBlocked: true,
        accountHeld: false,
      },
    );
  }
  if (outcome.senderHeld) {
    return new AppError(
      `This message was not sent. The conversation is suspended and your account is temporarily restricted. This is not a final decision. Contact ${SUPPORT_EMAIL}.`,
      HTTP_STATUS.BAD_REQUEST,
      {
        code: 'LEAKAGE_BLOCKED',
        conversationBlocked: true,
        accountBlocked: false,
        accountHeld: true,
      },
    );
  }
  return new AppError(
    'This message was not sent. The conversation is suspended pending review. A permanent block was not applied.',
    HTTP_STATUS.BAD_REQUEST,
    {
      code: 'LEAKAGE_BLOCKED',
      conversationBlocked: true,
      accountBlocked: false,
      accountHeld: false,
    },
  );
};

export const moderateFieldGroup = async ({ sender, conversation, values }) => {
  const inspections = values.map((value) => ({
    content: typeof value === 'string' ? value : '',
    leakage: typeof value === 'string' && value.trim() ? inspectMessageContent(value) : null,
  }));
  const qualifying = inspections.filter((item) => item.leakage?.qualifying);
  if (qualifying.length > 0) {
    const outcome = await commitQualifyingTexts({ sender, conversation, hits: qualifying });
    throw rejectionError(outcome);
  }

  const masked = [];
  for (const item of inspections) {
    if (item.leakage?.detectedType === 'link') {
      await recordMasked({
        conversationId: conversation._id,
        senderId: sender._id ?? sender.id,
        leakage: item.leakage,
      });
      masked.push(item.leakage.maskedContent);
    } else {
      masked.push(item.content);
    }
  }
  return masked;
};

export const moderateOutgoingText = async ({ sender, conversationId, content, conversation }) => {
  assertAccountAvailable(sender);
  const target = conversation || { _id: conversationId, participants: [] };
  const [masked] = await moderateFieldGroup({
    sender,
    conversation: target,
    values: [content],
  });
  if (masked !== content) {
    return { masked: true, maskedContent: masked, detectedType: 'link' };
  }
  return null;
};
