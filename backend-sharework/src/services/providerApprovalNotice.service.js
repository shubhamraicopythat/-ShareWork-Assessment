import { Resend } from 'resend';
import { env } from '../config/env.js';
import Notification from '../models/Notification.js';
import ProviderApprovalNotice from '../models/ProviderApprovalNotice.js';
import ProviderProfileChangeRequest from '../models/ProviderProfileChangeRequest.js';
import User from '../models/User.js';
import { notifyUser } from './notification.service.js';
import { sendWithResendClient } from './email/liveTransport.js';
import { renderDetailEmail } from './email/documents.js';
import { EMAIL_APP_URL } from './mail.service.js';
import { formatRequestTimestamp } from './connectionRequestTemplates.js';

const resend = new Resend(env.RESEND_API_KEY);

/** Resend replays the same Idempotency-Key for 24 hours. */
const NOTICE_WINDOW_MS = 24 * 60 * 60 * 1000;
const RECOVERY_LEASE_MS = 2 * 60 * 1000;
const MAX_SEND_ATTEMPTS = 2;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const logFailure = (outcome) => {
  console.error(outcome === 'unknown' ? 'Provider approval notice outcome unknown' : 'Provider approval notice failed');
};

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const validEmail = (email) => EMAIL_PATTERN.test(String(email || '').trim());

const plain = (value) => String(value ?? '').replace(/[\r\n]+/g, ' ').trim();

const defaultTransport = (payload, options) => sendWithResendClient(resend, payload, options);

let noticeTransport = defaultTransport;

export const setProviderApprovalTransportForTests = (transport) => {
  noticeTransport = transport ?? defaultTransport;
};

export const providerApprovalIdempotencyKey = (
  providerId,
  event,
  generation,
  channel,
  recipientId,
  requestId = '',
) =>
  requestId
    ? `provider-change:${requestId}:${event}:${generation}:${channel}:${recipientId}`
    : `provider-approval:${providerId}:${event}:${generation}:${channel}:${recipientId}`;

const eligibleAdmins = () =>
  User.find({ role: 'admin', isBanned: false, isVerified: true })
    .select('email name isBanned isVerified role')
    .lean();

const safeOriginUrl = (base, assign) => {
  if (!base || typeof base !== 'string' || !base.trim()) return null;
  let url;
  try {
    url = new URL(base.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  assign(url);
  url.hash = '';
  return url.toString();
};

export const buildAdminReviewUrl = (providerId, base = env.ADMIN_APP_URL) => {
  if (!/^[a-f0-9]{24}$/i.test(String(providerId || ''))) return null;
  return safeOriginUrl(base, (url) => {
    url.pathname = '/users';
    url.search = `?user=${String(providerId)}`;
  });
};

export const buildAdminChangeUrl = (requestId, base = env.ADMIN_APP_URL) => {
  if (!/^[a-f0-9]{24}$/i.test(String(requestId || ''))) return null;
  return safeOriginUrl(base, (url) => {
    url.pathname = '/profile-changes';
    url.search = `?request=${String(requestId)}`;
  });
};

export const buildProviderDashboardUrl = () =>
  safeOriginUrl(EMAIL_APP_URL, (url) => {
    url.pathname = '/dashboard/provider';
    url.search = '';
  });

const renderReviewEmail = (provider, reviewUrl) =>
  renderDetailEmail({
    role: 'admin',
    subject: 'ShareWork provider awaiting approval',
    eyebrow: 'Provider review',
    heading: 'A provider is awaiting approval',
    paragraphs: [
      `${plain(provider.name) || 'A provider'} created an account and is waiting for an admin decision. Email verification is separate from this review.`,
    ],
    rows: [
      ['Provider', plain(provider.name) || 'ShareWork provider'],
      ['Email', plain(provider.email)],
      ['Submitted', formatRequestTimestamp(provider.createdAt)],
    ],
    href: reviewUrl || undefined,
    cta: reviewUrl ? 'Review provider' : undefined,
  });

const renderDecisionEmail = (provider, event) => {
  const dashboardUrl = buildProviderDashboardUrl();
  if (event === 'approved') {
    return renderDetailEmail({
      role: 'provider',
      subject: 'Your ShareWork profile is approved',
      eyebrow: 'Provider approval',
      heading: 'Your profile is approved',
      paragraphs: [
        'An admin approved your provider profile. Customers can see your public profile and active services when the usual listing rules are met.',
        'Open your provider dashboard to review your profile and services.',
      ],
      href: dashboardUrl || undefined,
      cta: dashboardUrl ? 'Open provider dashboard' : undefined,
    });
  }

  const reason = plain(provider.providerRejectionReason);
  return renderDetailEmail({
    role: 'provider',
    subject: 'Your ShareWork profile was not approved',
    eyebrow: 'Provider review',
    heading: 'Your profile was not approved',
    paragraphs: [
      reason
        ? `An admin did not approve your profile. Reason: ${reason}`
        : 'An admin did not approve your profile.',
      'You can update your profile and request another review from your provider dashboard. Customers cannot see your profile until it is approved.',
    ],
    href: dashboardUrl || undefined,
    cta: dashboardUrl ? 'Open provider dashboard' : undefined,
  });
};

const renderChangeEmail = (provider, claim, request) => {
  const reason = plain(request?.reviewReason);
  const dashboardUrl = buildProviderDashboardUrl();
  if (claim.event === 'change_submitted') {
    const reviewUrl = buildAdminChangeUrl(claim.requestId);
    return renderDetailEmail({
      role: 'admin',
      subject: 'ShareWork provider profile change',
      eyebrow: 'Profile change',
      heading: 'A provider submitted profile changes',
      paragraphs: [
        `${plain(provider.name) || 'A provider'} submitted changes for admin review. The live profile stays as it is until you approve them.`,
      ],
      rows: [
        ['Provider', plain(provider.name) || 'ShareWork provider'],
        ['Email', plain(provider.email)],
        ['Version', String(request?.generation || claim.generation || 1)],
      ],
      href: reviewUrl || undefined,
      cta: reviewUrl ? 'Review changes' : undefined,
    });
  }

  if (claim.event === 'change_approved') {
    return renderDetailEmail({
      role: 'provider',
      subject: 'Your ShareWork profile changes are approved',
      eyebrow: 'Profile change',
      heading: 'Your profile changes are approved',
      paragraphs: [
        'An admin approved your profile changes. Customers now see the updated profile.',
      ],
      href: dashboardUrl || undefined,
      cta: dashboardUrl ? 'Open provider dashboard' : undefined,
    });
  }

  if (claim.event === 'change_corrections') {
    return renderDetailEmail({
      role: 'provider',
      subject: 'ShareWork profile changes need corrections',
      eyebrow: 'Profile change',
      heading: 'Corrections were requested',
      paragraphs: [
        reason
          ? `An admin asked you to correct the proposed profile changes. Feedback: ${reason}`
          : 'An admin asked you to correct the proposed profile changes.',
        'Your approved profile is unchanged. Update the proposal and submit it again.',
      ],
      href: dashboardUrl || undefined,
      cta: dashboardUrl ? 'Open provider dashboard' : undefined,
    });
  }

  return renderDetailEmail({
    role: 'provider',
    subject: 'Your ShareWork profile changes were not approved',
    eyebrow: 'Profile change',
    heading: 'Your profile changes were not approved',
    paragraphs: [
      reason
        ? `An admin did not apply your profile changes. Reason: ${reason}`
        : 'An admin did not apply your profile changes.',
      'Your approved profile is unchanged.',
    ],
    href: dashboardUrl || undefined,
    cta: dashboardUrl ? 'Open provider dashboard' : undefined,
  });
};

const insertClaim = async (fields) => {
  try {
    return await ProviderApprovalNotice.create(fields);
  } catch (error) {
    if (error?.code === 11000) {
      return ProviderApprovalNotice.findOne({ idempotencyKey: fields.idempotencyKey });
    }
    throw error;
  }
};

const claimFields = ({ provider, event, generation, channel, recipient, requestId }) => ({
  providerId: provider._id,
  event,
  generation,
  channel,
  recipientId: recipient._id,
  recipientEmail: validEmail(recipient.email) ? String(recipient.email).trim() : '',
  idempotencyKey: providerApprovalIdempotencyKey(
    provider._id,
    event,
    generation,
    channel,
    recipient._id,
    requestId || '',
  ),
  ...(requestId ? { requestId } : {}),
  status: 'pending',
  attemptCount: 0,
  lockedUntil: null,
  claimedAt: new Date(),
  recoveryClosed: false,
  resendMessageId: '',
});

const sendRendered = async ({ to, rendered, idempotencyKey }) => {
  if (!env.RESEND_FROM || !validEmail(to)) {
    logFailure('failed');
    return { outcome: 'failed', id: null };
  }

  try {
    const result = await noticeTransport(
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
      logFailure('failed');
      return { outcome: 'failed', id: null };
    }
    return { outcome: 'sent', id: result?.data?.id ?? null };
  } catch {
    logFailure('unknown');
    return { outcome: 'unknown', id: null };
  }
};

const reviewCopy = (provider, generation) => {
  const name = plain(provider?.name) || 'A provider';
  return {
    title: 'Provider awaiting approval',
    message:
      generation > 1
        ? `${name} requested another provider review.`
        : `${name} is awaiting admin approval.`,
    link: `/users?user=${provider?._id || ''}`,
  };
};

const finishClaim = async (claim) => {
  const provider = await User.findById(claim.providerId)
    .select('name email role createdAt providerApprovalStatus providerRejectionReason providerReviewGeneration')
    .lean();
  const recipient = await User.findById(claim.recipientId)
    .select('name email role isBanned isVerified')
    .lean();

  const permanent = async () => {
    await ProviderApprovalNotice.updateOne(
      { _id: claim._id },
      { $set: { status: 'failed', recoveryClosed: true, lockedUntil: null } },
    );
    return 'failed';
  };

  if (!provider || provider.role !== 'provider' || !recipient || recipient.isBanned) {
    logFailure('failed');
    return permanent();
  }

  if (claim.channel === 'in_app') {
    if (recipient.role !== 'admin' || !recipient.isVerified || !validEmail(recipient.email)) {
      logFailure('failed');
      return permanent();
    }
    try {
      const copy =
        claim.event === 'change_submitted'
          ? {
              title: 'Provider profile change',
              message: `${plain(provider?.name) || 'A provider'} submitted a profile change for review.`,
              link: `/profile-changes?request=${claim.requestId || ''}`,
            }
          : reviewCopy(provider, claim.generation);
      const existing = await Notification.findOne({
        userId: recipient._id,
        type: 'system',
        link: copy.link,
        message: copy.message,
      }).select('_id');
      if (!existing) {
        await notifyUser({
          userId: recipient._id,
          type: 'system',
          title: copy.title,
          message: copy.message,
          link: copy.link,
        });
      }
      await ProviderApprovalNotice.updateOne(
        { _id: claim._id },
        { $set: { status: 'sent', lockedUntil: null } },
      );
      return 'sent';
    } catch {
      logFailure('failed');
      const attempts = claim.attemptCount;
      await ProviderApprovalNotice.updateOne(
        { _id: claim._id },
        {
          $set: {
            status: 'failed',
            lockedUntil: null,
            recoveryClosed: attempts >= MAX_SEND_ATTEMPTS,
          },
        },
      );
      return 'failed';
    }
  }

  const adminAudience = claim.event === 'review_requested' || claim.event === 'change_submitted';
  if (!validEmail(recipient.email) || (adminAudience && (recipient.role !== 'admin' || !recipient.isVerified))) {
    logFailure('failed');
    return permanent();
  }

  const reviewUrl = buildAdminReviewUrl(provider._id);
  let rendered;
  if (String(claim.event).startsWith('change_')) {
    const request = claim.requestId
      ? await ProviderProfileChangeRequest.findById(claim.requestId).select('reviewReason generation').lean()
      : null;
    rendered = renderChangeEmail(provider, claim, request);
  } else {
    rendered =
      claim.event === 'review_requested'
        ? renderReviewEmail(provider, reviewUrl)
        : renderDecisionEmail(provider, claim.event);
  }
  const result = await sendRendered({
    to: recipient.email,
    rendered,
    idempotencyKey: claim.idempotencyKey,
  });
  await ProviderApprovalNotice.updateOne(
    { _id: claim._id },
    {
      $set: {
        status: result.outcome,
        resendMessageId: result.id || '',
        lockedUntil: null,
        recipientEmail: recipient.email,
        recoveryClosed: result.outcome !== 'sent' && claim.attemptCount >= MAX_SEND_ATTEMPTS,
      },
    },
  );
  return result.outcome;
};

const acquireFilter = (now) => ({
  status: { $in: ['pending', 'failed', 'unknown'] },
  recoveryClosed: false,
  claimedAt: { $gte: new Date(now.getTime() - NOTICE_WINDOW_MS) },
  attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
});

const drainClaims = async () => {
  for (;;) {
    const now = new Date();
    const claim = await ProviderApprovalNotice.findOneAndUpdate(
      acquireFilter(now),
      {
        $set: { lockedUntil: new Date(now.getTime() + RECOVERY_LEASE_MS) },
        $inc: { attemptCount: 1 },
      },
      { new: true, sort: { claimedAt: 1, _id: 1 } },
    );
    if (!claim) return;
    const outcome = await finishClaim(claim);
    if (outcome !== 'sent' && claim.attemptCount < MAX_SEND_ATTEMPTS) {
      await pause(25);
    }
  }
};

const closeExpiredClaims = (now) =>
  ProviderApprovalNotice.updateMany(
    {
      status: { $in: ['pending', 'failed', 'unknown'] },
      recoveryClosed: false,
      claimedAt: { $lt: new Date(now.getTime() - NOTICE_WINDOW_MS) },
    },
    { $set: { recoveryClosed: true, lockedUntil: null } },
  );

/**
 * Bell and email use the same admin audience as moderation alerts:
 * verified, not banned, and a usable email address. An admin who fails
 * that check receives neither channel.
 */
export const queueProviderApprovalNotices = async (provider, event) => {
  if (!provider?._id || provider.role !== 'provider') return [];
  const generation = Number(provider.providerReviewGeneration) || 1;
  const recipients = [];

  if (event === 'review_requested') {
    const admins = await eligibleAdmins();
    for (const admin of admins) {
      if (!validEmail(admin.email)) continue;
      recipients.push({ recipient: admin, channels: ['in_app', 'email'] });
    }
  } else if (validEmail(provider.email)) {
    recipients.push({
      recipient: { _id: provider._id, email: provider.email },
      channels: ['email'],
    });
  }

  const claims = [];
  for (const entry of recipients) {
    for (const channel of entry.channels) {
      const claim = await insertClaim(
        claimFields({
          provider,
          event,
          generation,
          channel,
          recipient: entry.recipient,
        }),
      );
      if (claim) claims.push(claim);
    }
  }

  await drainClaims();
  return claims;
};

export const ensureProviderReviewNotices = (provider) =>
  queueProviderApprovalNotices(provider, 'review_requested');

export const ensureProviderDecisionNotice = (provider, event) =>
  queueProviderApprovalNotices(provider, event);

export const queueProviderChangeNotices = async (provider, request, event) => {
  if (!provider?._id || provider.role !== 'provider' || !request?._id) return [];
  const generation = Number(request.generation) || 1;
  const recipients = [];

  if (event === 'change_submitted') {
    const admins = await eligibleAdmins();
    for (const admin of admins) {
      if (!validEmail(admin.email)) continue;
      recipients.push({ recipient: admin, channels: ['in_app', 'email'] });
    }
  } else if (validEmail(provider.email)) {
    recipients.push({
      recipient: { _id: provider._id, email: provider.email },
      channels: ['email'],
    });
  }

  const claims = [];
  for (const entry of recipients) {
    for (const channel of entry.channels) {
      const claim = await insertClaim(
        claimFields({
          provider,
          event,
          generation,
          channel,
          recipient: entry.recipient,
          requestId: request._id,
        }),
      );
      if (claim) claims.push(claim);
    }
  }

  await drainClaims();
  return claims;
};

export const recoverProviderApprovalNotices = async (now = new Date()) => {
  await closeExpiredClaims(now);
  await drainClaims();
};
