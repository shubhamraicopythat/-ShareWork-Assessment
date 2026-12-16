import { HTTP_STATUS } from '../constants/httpStatus.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { toAdminUser, toSafeUser } from '../utils/safeUser.js';
import { writeAudit } from './audit.service.js';
import { clearLandingCache } from './landing.service.js';
import { notifyUser } from './notification.service.js';
import {
  ensureProviderDecisionNotice,
  ensureProviderReviewNotices,
} from './providerApprovalNotice.service.js';

const providerOr404 = async (providerId) => {
  const existing = await User.findById(providerId);
  if (!existing || existing.role !== 'provider') {
    throw new AppError('Provider not found', HTTP_STATUS.NOT_FOUND);
  }
  return existing;
};

const afterDecision = async (provider, event) => {
  clearLandingCache();
  try {
    await ensureProviderDecisionNotice(provider, event);
  } catch {
    console.error('Provider approval notice failed');
  }
};

export const approveProvider = async (providerId, actor) => {
  const updated = await User.findOneAndUpdate(
    {
      _id: providerId,
      role: 'provider',
      providerApprovalStatus: { $in: ['pending', 'rejected'] },
    },
    {
      $set: { providerApprovalStatus: 'approved' },
      $unset: { providerRejectionReason: 1 },
    },
    { new: true },
  );

  if (!updated) {
    const existing = await providerOr404(providerId);
    if (existing.providerApprovalStatus === 'approved') {
      return { user: toAdminUser(existing), changed: false };
    }
    throw new AppError('This provider is not awaiting review', HTTP_STATUS.CONFLICT);
  }

  await afterDecision(updated, 'approved');
  try {
    await writeAudit({
      adminId: actor?.id,
      action: 'provider.approve',
      targetType: 'user',
      targetId: updated._id,
      previousState: { providerApprovalStatus: 'pending_or_rejected' },
      currentState: { providerApprovalStatus: 'approved' },
    });
  } catch {
    console.error('Provider approval audit failed');
  }
  return { user: toAdminUser(updated), changed: true };
};

export const rejectProvider = async (providerId, reason, actor) => {
  const trimmed = String(reason || '').trim();
  if (!trimmed) {
    throw new AppError('Reason is required', HTTP_STATUS.BAD_REQUEST);
  }

  const updated = await User.findOneAndUpdate(
    {
      _id: providerId,
      role: 'provider',
      providerApprovalStatus: 'pending',
    },
    {
      $set: {
        providerApprovalStatus: 'rejected',
        providerRejectionReason: trimmed,
      },
    },
    { new: true },
  );

  if (!updated) {
    const existing = await providerOr404(providerId);
    if (existing.providerApprovalStatus === 'rejected') {
      return { user: toAdminUser(existing), changed: false };
    }
    throw new AppError('Only a pending provider can be rejected', HTTP_STATUS.CONFLICT);
  }

  await afterDecision(updated, 'rejected');
  try {
    await writeAudit({
      adminId: actor?.id,
      action: 'provider.reject',
      targetType: 'user',
      targetId: updated._id,
      currentState: { providerApprovalStatus: 'rejected' },
    });
  } catch {
    console.error('Provider approval audit failed');
  }
  return { user: toAdminUser(updated), changed: true };
};

export const messageProvider = async (providerId, message, actor) => {
  const trimmed = String(message ?? '').trim();
  if (!trimmed) {
    throw new AppError('Message is required', HTTP_STATUS.BAD_REQUEST);
  }

  const provider = await providerOr404(providerId);

  await notifyUser({
    userId: provider._id,
    type: 'system',
    title: 'Update your provider profile',
    message: trimmed,
    link: '/profile',
  });

  try {
    await writeAudit({
      adminId: actor?.id,
      action: 'provider.message',
      targetType: 'user',
      targetId: provider._id,
      currentState: { message: trimmed },
    });
  } catch {
    console.error('Provider message audit failed');
  }

  return { sent: true, user: toAdminUser(provider) };
};

export const resubmitProviderReview = async (providerId) => {
  const updated = await User.findOneAndUpdate(
    {
      _id: providerId,
      role: 'provider',
      providerApprovalStatus: 'rejected',
    },
    {
      $set: { providerApprovalStatus: 'pending' },
      $unset: { providerRejectionReason: 1 },
      $inc: { providerReviewGeneration: 1 },
    },
    { new: true },
  );

  if (!updated) {
    const existing = await providerOr404(providerId);
    throw new AppError(
      existing.providerApprovalStatus === 'pending'
        ? 'This profile is already awaiting review'
        : 'Only a rejected provider can request another review',
      HTTP_STATUS.CONFLICT,
    );
  }

  clearLandingCache();
  try {
    await ensureProviderReviewNotices(updated);
  } catch {
    console.error('Provider approval notice failed');
  }

  return { user: toSafeUser(updated), changed: true };
};
