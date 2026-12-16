import { Resend } from 'resend';
import { env } from '../config/env.js';
import LeakageLog from '../models/LeakageLog.js';
import ModerationAlert from '../models/ModerationAlert.js';
import User from '../models/User.js';
import { notifyUser } from './notification.service.js';
import { categoryLabel } from './moderationPolicy.js';
import ModerationIncident from '../models/ModerationIncident.js';
import {
  renderFinalBlockEmail,
  renderHoldEmail,
  renderIncidentAdminEmail,
  renderModerationAlertEmail,
  renderRestoreEmail,
} from './moderationAlertTemplates.js';
import { sendWithResendClient } from './email/liveTransport.js';

const resend = new Resend(env.RESEND_API_KEY);
const MAX_SEND_ATTEMPTS = 2;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const inflight = new Set();

const defaultModerationTransport = (payload, options) => sendWithResendClient(resend, payload, options);

let moderationTransport = defaultModerationTransport;

export const setModerationTransportForTests = (transport) => {
  moderationTransport = transport ?? defaultModerationTransport;
};

const logFailure = () => {
  console.error('Moderation alert failed');
};

const validEmail = (email) => EMAIL_PATTERN.test(String(email || '').trim());

const eligibleAdmins = () =>
  User.find({ role: 'admin', isBanned: false, isVerified: true }).select('email name isBanned isVerified role').lean();

const alertKey = (violationId, providerId, channel, recipientId) =>
  `moderation-block:${violationId}:${providerId}:${channel}:${recipientId}`;

const insertAlert = async (fields) => {
  try {
    return await ModerationAlert.create(fields);
  } catch (error) {
    if (error?.code === 11000) {
      return ModerationAlert.findOne({ idempotencyKey: fields.idempotencyKey });
    }
    throw error;
  }
};

const deliverEmail = async (alert, rendered) => {
  if (!env.RESEND_FROM || !validEmail(alert.recipientEmail)) {
    logFailure();
    return { outcome: 'failed', id: null };
  }

  try {
    const result = await moderationTransport(
      {
        from: env.RESEND_FROM,
        to: [alert.recipientEmail],
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
      },
      { idempotencyKey: alert.idempotencyKey },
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

const labelsFor = (events, userId) =>
  (events || [])
    .filter((event) => String(event.senderId) === String(userId))
    .map((event) => categoryLabel(event.ruleId || event.detectedType))
    .filter(Boolean);

const loadIncidentView = async (incidentId) => {
  const incident = await ModerationIncident.findById(incidentId).lean();
  if (!incident) return null;
  const [events, customer, provider] = await Promise.all([
    LeakageLog.find({ incidentId }).select('senderId ruleId detectedType actorRole confidence').lean(),
    User.findById(incident.customerId).select('name role').lean(),
    User.findById(incident.providerId).select('name role').lean(),
  ]);
  return {
    id: String(incident._id),
    conversationId: String(incident.conversationId),
    initiatorId: String(incident.initiatorId),
    resolveAt: incident.resolveAt,
    customerOutcome: incident.customerOutcome,
    providerOutcome: incident.providerOutcome,
    customer: customer ? { id: String(customer._id), role: customer.role } : null,
    provider: provider ? { id: String(provider._id), role: provider.role } : null,
    events: events.map((event) => ({
      actorId: event.senderId ? String(event.senderId) : '',
      actorRole: event.actorRole || '',
      ruleId: event.ruleId || event.detectedType || '',
      confidence: event.confidence || '',
      senderId: event.senderId,
    })),
  };
};

const renderTyped = (alert, incident, recipient) => {
  const categories = labelsFor(incident?.events, alert.recipientId);
  if (alert.kind === 'hold') {
    return renderHoldEmail({
      role: recipient?.role,
      wasSender: categories.length > 0,
      categories,
      resolveAt: incident?.resolveAt,
    });
  }
  if (alert.kind === 'final_block') {
    return renderFinalBlockEmail({ role: recipient?.role, categories });
  }
  if (alert.kind === 'restore') {
    return renderRestoreEmail({ role: recipient?.role, hadOwnEvent: categories.length > 0 });
  }
  return renderIncidentAdminEmail({ incident });
};

const finishTypedAlert = async (alert) => {
  const view = alert.incidentId ? await loadIncidentView(alert.incidentId) : null;
  const recipient = await User.findById(alert.recipientId).select('name email role').lean();

  if (alert.kind === 'admin_open' && alert.channel === 'in_app') {
    try {
      await notifyUser({
        userId: alert.recipientId,
        type: 'system',
        title: 'Chat safety review opened',
        message: 'A conversation was suspended for a safety review. Open the incident for the redacted summary.',
        link: `/violations/${alert.incidentId}`,
      });
      await ModerationAlert.updateOne(
        { _id: alert._id },
        { $set: { status: 'sent', attemptCount: alert.attemptCount + 1 } },
      );
      return 'sent';
    } catch {
      logFailure();
      await ModerationAlert.updateOne(
        { _id: alert._id },
        { $set: { status: 'failed', attemptCount: alert.attemptCount + 1 } },
      );
      return 'failed';
    }
  }

  const rendered = renderTyped(alert, view, recipient);
  const result = await deliverEmail(alert, rendered);
  await ModerationAlert.updateOne(
    { _id: alert._id },
    {
      $set: {
        status: result.outcome,
        attemptCount: alert.attemptCount + 1,
        resendMessageId: result.id || '',
        recoveryClosed: result.outcome !== 'sent' && alert.attemptCount + 1 >= MAX_SEND_ATTEMPTS,
      },
    },
  );
  return result.outcome;
};

const finishAlert = async (alert) => {
  if (alert.status === 'sent' || alert.recoveryClosed) return alert.status;
  if (alert.kind && alert.kind !== 'legacy') return finishTypedAlert(alert);
  const provider = await User.findById(alert.providerId).select('name isBanned').lean();
  const violation = await LeakageLog.findById(alert.violationId).select('reasonCode detectedType createdAt').lean();
  const rendered = renderModerationAlertEmail({
    providerId: String(alert.providerId),
    providerName: provider?.name || 'Provider',
    violationId: String(alert.violationId),
    reasonCode: violation?.reasonCode || violation?.detectedType || 'PHONE_NUMBER',
    createdAt: violation?.createdAt || alert.createdAt,
    accountBlocked: Boolean(provider?.isBanned),
  });

  if (alert.channel === 'in_app') {
    try {
      await notifyUser({
        userId: alert.recipientId,
        type: 'system',
        title: 'Provider blocked for contact sharing',
        message: 'A provider account was blocked for sharing contact details in chat. Open the violation for the safe summary.',
        link: `/violations/${alert.violationId}`,
      });
      await ModerationAlert.updateOne(
        { _id: alert._id },
        { $set: { status: 'sent', attemptCount: alert.attemptCount + 1 } },
      );
      return 'sent';
    } catch {
      logFailure();
      await ModerationAlert.updateOne(
        { _id: alert._id },
        { $set: { status: 'failed', attemptCount: alert.attemptCount + 1 } },
      );
      return 'failed';
    }
  }

  const result = await deliverEmail(alert, rendered);
  await ModerationAlert.updateOne(
    { _id: alert._id },
    {
      $set: {
        status: result.outcome,
        attemptCount: alert.attemptCount + 1,
        resendMessageId: result.id || '',
        recoveryClosed: result.outcome !== 'sent' && alert.attemptCount + 1 >= MAX_SEND_ATTEMPTS,
      },
    },
  );
  return result.outcome;
};

export const ensureModerationAlerts = async ({ violationId, providerId }) => {
  const admins = await eligibleAdmins();
  const claims = [];
  for (const admin of admins) {
    if (!validEmail(admin.email)) continue;
    for (const channel of ['in_app', 'email']) {
      const claim = await insertAlert({
        violationId,
        providerId,
        recipientId: admin._id,
        recipientEmail: admin.email,
        channel,
        idempotencyKey: alertKey(violationId, providerId, channel, admin._id),
        status: 'pending',
        attemptCount: 0,
        recoveryClosed: false,
      });
      if (claim) claims.push(claim);
    }
  }
  return claims;
};

export const processModerationAlerts = async ({ violationId, providerId }) => {
  const claims = await ensureModerationAlerts({ violationId, providerId });
  for (const claim of claims) {
    const current = await ModerationAlert.findById(claim._id);
    if (!current || current.status === 'sent') continue;
    const outcome = await finishAlert(current);
    if (outcome !== 'sent' && current.attemptCount + 1 < MAX_SEND_ATTEMPTS) {
      const retry = await ModerationAlert.findById(claim._id);
      if (retry && retry.status !== 'sent') await finishAlert(retry);
    }
  }
};

export const scheduleModerationAlerts = (args) => {
  const job = processModerationAlerts(args)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });
  inflight.add(job);
  return job;
};

export const settleModerationAlerts = () => Promise.all([...inflight]);

const track = (work) => {
  const job = Promise.resolve()
    .then(work)
    .catch(() => {
      logFailure();
    })
    .finally(() => {
      inflight.delete(job);
    });
  inflight.add(job);
  return job;
};

const claimFields = async (fields) => {
  const claim = await insertAlert(fields);
  if (!claim || claim.status === 'sent' || claim.recoveryClosed) return;
  const outcome = await finishAlert(claim);
  if (outcome !== 'sent' && claim.attemptCount + 1 < MAX_SEND_ATTEMPTS) {
    const retry = await ModerationAlert.findById(claim._id);
    if (retry && retry.status !== 'sent') await finishAlert(retry);
  }
};

const mailUser = async (incident, user, kind) => {
  if (!user?.email) return;
  const version = incident.notificationVersion || 1;
  await claimFields({
    violationId: incident._id,
    incidentId: incident._id,
    providerId: incident.providerId,
    recipientId: user._id,
    recipientEmail: user.email,
    channel: 'email',
    kind,
    decisionVersion: version,
    idempotencyKey: `${kind}:${incident._id}:${user._id}:email:v${version}`,
    status: 'pending',
    attemptCount: 0,
    recoveryClosed: false,
  });
};

const finishExistingHold = async (incident, user) => {
  const hold = await ModerationAlert.findOne({
    incidentId: incident._id,
    recipientId: user._id,
    kind: 'hold',
    channel: 'email',
  });
  if (!hold || hold.status === 'sent' || hold.recoveryClosed) return hold;
  await finishAlert(hold);
  return ModerationAlert.findById(hold._id);
};

export const ensureIncidentEmails = async (incident) => {
  const [customer, provider, admins] = await Promise.all([
    User.findById(incident.customerId).select('email role name moderationStatus isBanned'),
    User.findById(incident.providerId).select('email role name moderationStatus isBanned'),
    eligibleAdmins(),
  ]);
  for (const user of [customer, provider]) {
    if (user?.moderationStatus === 'temporary_hold') await mailUser(incident, user, 'hold');
  }
  const version = incident.notificationVersion || 1;
  for (const admin of admins) {
    if (!validEmail(admin.email)) continue;
    await claimFields({
      violationId: incident._id,
      incidentId: incident._id,
      providerId: incident.providerId,
      recipientId: admin._id,
      recipientEmail: admin.email,
      channel: 'email',
      kind: 'admin_open',
      decisionVersion: version,
      idempotencyKey: `admin-open:${incident._id}:${admin._id}:email:v${version}`,
      status: 'pending',
      attemptCount: 0,
      recoveryClosed: false,
    });
    await claimFields({
      violationId: incident._id,
      incidentId: incident._id,
      providerId: incident.providerId,
      recipientId: admin._id,
      recipientEmail: admin.email,
      channel: 'in_app',
      kind: 'admin_open',
      decisionVersion: version,
      idempotencyKey: `admin-open:${incident._id}:${admin._id}:in_app:v${version}`,
      status: 'pending',
      attemptCount: 0,
      recoveryClosed: false,
    });
  }
};

export const ensureOutcomeEmails = (incident, _events) =>
  track(async () => {
    const version = incident.notificationVersion || 1;
    const source = { ...incident.toObject?.() ?? incident, notificationVersion: version };
    const log = incident.decisionLog || [];
    const blocked = new Set(
      log.filter((entry) => entry.action === 'permanent_block' && entry.userId).map((entry) => String(entry.userId)),
    );
    const restored = new Set(
      log.filter((entry) => entry.action === 'hold_released' && entry.userId).map((entry) => String(entry.userId)),
    );
    const sendAfterHold = async (userId, kind) => {
      const user = await User.findById(userId).select('email role name moderationStatus');
      if (!user) return;
      const hold = await finishExistingHold(source, user);
      if (!hold) await mailUser(source, user, 'hold');
      await mailUser(source, user, kind);
    };
    for (const userId of blocked) await sendAfterHold(userId, 'final_block');
    for (const userId of restored) {
      if (blocked.has(userId)) continue;
      await sendAfterHold(userId, 'restore');
    }
  });

export const recoverModerationAlerts = async () => {
  const pending = await ModerationAlert.find({
    status: { $in: ['pending', 'failed', 'unknown'] },
    recoveryClosed: false,
    attemptCount: { $lt: MAX_SEND_ATTEMPTS },
  }).limit(100);
  for (const alert of pending) {
    try {
      await finishAlert(alert);
    } catch {
      logFailure();
    }
  }
};
