import { randomUUID } from 'node:crypto';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import Conversation from '../models/Conversation.js';
import LeakageLog from '../models/LeakageLog.js';
import ModerationIncident from '../models/ModerationIncident.js';
import User from '../models/User.js';
import { disconnectUserSockets } from '../config/socketRegistry.js';
import { maskAllLeakage, eventKeyFor } from '../utils/leakageDetection.js';
import { writeAudit, writeSystemAudit } from './audit.service.js';
import {
  ensureIncidentEmails,
  ensureOutcomeEmails,
} from './moderationAlert.service.js';
import { categoryLabel, permanentAuthorized, RESOLUTION_WINDOW_MS } from './moderationPolicy.js';

const LEASE_MS = 30_000;
const OPEN_STATUSES = ['open', 'pending_sanctions'];

const disconnect = (userId) => {
  setImmediate(() => {
    try {
      disconnectUserSockets(userId);
    } catch {
      // A closed socket must not change the moderation result.
    }
  });
};

const note = (incident, action, userId, reason) => {
  incident.decisionLog.push({ at: new Date(), action, userId, reason: reason || '' });
};

export const applyTemporaryHold = async (user, incident, reason) => {
  if (!user) return { applied: false, skipped: 'missing' };
  if (user.moderationStatus === 'permanent_block' || (user.isBanned && user.moderationStatus !== 'temporary_hold')) {
    return { applied: false, skipped: 'permanent' };
  }

  const previous = user.moderationStatus;
  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      moderationStatus: { $ne: 'permanent_block' },
      isBanned: { $ne: true },
    },
    {
      $set: { moderationStatus: 'temporary_hold', moderationReason: reason },
      $addToSet: { moderationHoldIncidentIds: incident._id },
    },
    { new: true },
  );
  if (!updated) {
    const current = await User.findById(user._id).select('moderationStatus isBanned moderationHoldIncidentIds');
    if (current?.moderationStatus === 'temporary_hold') {
      await User.updateOne(
        { _id: user._id, moderationStatus: 'temporary_hold' },
        { $addToSet: { moderationHoldIncidentIds: incident._id } },
      );
      return { applied: false, skipped: 'already_held' };
    }
    return { applied: false, skipped: 'permanent' };
  }
  if (previous !== 'temporary_hold') {
    await writeSystemAudit({
      action: 'moderation.temporary_hold',
      targetType: 'user',
      targetId: user._id,
      previousState: { moderationStatus: previous },
      currentState: { moderationStatus: 'temporary_hold', incidentId: String(incident._id) },
      metadata: { incidentId: String(incident._id), source: 'moderation' },
    });
    disconnect(user._id);
  }
  return { applied: true };
};

export const applyPermanentBlock = async (user, incident, reason) => {
  const previous = await User.findOneAndUpdate(
    { _id: user._id, moderationStatus: { $ne: 'permanent_block' } },
    {
      $set: {
        moderationStatus: 'permanent_block',
        moderationReason: reason,
        moderationPermanentIncidentId: incident._id,
        isBanned: true,
        bannedReason: reason,
      },
      $pull: { moderationHoldIncidentIds: incident._id },
    },
  );
  if (!previous) return { applied: false };
  if (previous.moderationStatus !== 'permanent_block') {
    await writeSystemAudit({
      action: 'moderation.permanent_block',
      targetType: 'user',
      targetId: user._id,
      previousState: { moderationStatus: previous.moderationStatus, isBanned: previous.isBanned },
      currentState: { moderationStatus: 'permanent_block', isBanned: true, bannedReason: reason },
      metadata: { incidentId: String(incident._id), source: 'moderation' },
    });
    if (user.role === 'provider') {
      const log = await LeakageLog.findOne({ incidentId: incident._id, senderId: user._id }).sort({ createdAt: 1, _id: 1 });
      await writeSystemAudit({
        action: 'provider.auto_blocked_for_contact_sharing',
        targetType: 'user',
        targetId: user._id,
        previousState: { isBanned: false },
        currentState: { isBanned: true, bannedReason: reason },
        metadata: {
          incidentId: String(incident._id),
          violationId: log ? String(log._id) : '',
          source: 'moderation',
        },
      });
    }
    disconnect(user._id);
  }
  return { applied: true };
};

export const releaseTemporaryHold = async (userId, incident, reason) => {
  const user = await User.findById(userId);
  if (!user) return { applied: false, skipped: 'missing' };
  if (user.moderationStatus === 'permanent_block' || user.moderationPermanentIncidentId) {
    await User.updateOne({ _id: userId }, { $pull: { moderationHoldIncidentIds: incident._id } });
    return { applied: false, skipped: 'permanent' };
  }

  await User.updateOne({ _id: userId }, { $pull: { moderationHoldIncidentIds: incident._id } });
  const refreshed = await User.findById(userId).select('moderationStatus moderationHoldIncidentIds isBanned');
  if (!refreshed || refreshed.moderationStatus === 'permanent_block') {
    return { applied: false, skipped: 'permanent' };
  }
  if ((refreshed.moderationHoldIncidentIds || []).length > 0) {
    return { applied: false, skipped: 'other_hold' };
  }
  if (refreshed.moderationStatus !== 'temporary_hold') return { applied: false, skipped: 'not_held' };

  const updated = await User.findOneAndUpdate(
    { _id: userId, moderationStatus: 'temporary_hold', moderationHoldIncidentIds: { $size: 0 } },
    { $set: { moderationStatus: 'active', moderationReason: '' } },
  );
  if (!updated) return { applied: false, skipped: 'race' };
  await writeSystemAudit({
    action: 'moderation.hold_released',
    targetType: 'user',
    targetId: userId,
    previousState: { moderationStatus: 'temporary_hold' },
    currentState: { moderationStatus: 'active' },
    metadata: { incidentId: String(incident._id), reason, source: 'moderation' },
  });
  return { applied: true };
};

const userIsProtected = (user) =>
  Boolean(user) &&
  (user.moderationStatus === 'temporary_hold' ||
    user.moderationStatus === 'permanent_block' ||
    user.isBanned);

const HOLD_REASON = 'Temporary safety hold while this chat is reviewed';

const ensureBothHeld = async (incident, customer, provider) => {
  const holdIfPending = (user, outcome) => {
    if (!user || outcome !== 'pending') return Promise.resolve({ applied: false, skipped: 'decided' });
    return applyTemporaryHold(user, incident, HOLD_REASON);
  };
  const results = await Promise.all([
    holdIfPending(customer, incident.customerOutcome),
    holdIfPending(provider, incident.providerOutcome),
  ]);
  const [freshCustomer, freshProvider] = await Promise.all([
    User.findById(customer._id),
    User.findById(provider._id),
  ]);
  const ready =
    (incident.customerOutcome !== 'pending' || userIsProtected(freshCustomer)) &&
    (incident.providerOutcome !== 'pending' || userIsProtected(freshProvider));
  return {
    ready,
    customer: freshCustomer,
    provider: freshProvider,
    results,
  };
};

const noteHoldTransition = (incident, person, result) => {
  if (!person) return;
  const id = String(person._id);
  const has = (action) =>
    (incident.decisionLog || []).some((entry) => entry.action === action && String(entry.userId) === id);
  const alreadyPermanent =
    result?.skipped === 'permanent' ||
    person.moderationStatus === 'permanent_block' ||
    (person.isBanned && person.moderationStatus !== 'temporary_hold');
  if (alreadyPermanent) {
    if (!has('left_existing_block')) {
      note(incident, 'left_existing_block', person._id, 'Existing permanent block left unchanged');
    }
    return;
  }
  if (result?.applied && !has('temporary_hold')) {
    note(incident, 'temporary_hold', person._id, HOLD_REASON);
  }
};

const blockConversation = async (conversationId) => {
  await Conversation.updateOne(
    { _id: conversationId, isBlocked: { $ne: true } },
    { $set: { isBlocked: true, blockedReason: 'Chat suspended for a safety review' } },
  );
};

const loadPair = async (conversation) => {
  const ids = (conversation.participants || []).map((item) => item._id ?? item);
  const people = await User.find({ _id: { $in: ids } });
  const customer = people.find((person) => person.role === 'customer');
  const provider = people.find((person) => person.role === 'provider');
  if (!customer || !provider || people.length !== 2) return null;
  return { customer, provider };
};

const rememberEvent = async ({ incident, sender, leakage, content }) => {
  const eventKey = eventKeyFor(incident.conversationId, sender._id, leakage.ruleId, content);
  try {
    return await LeakageLog.create({
      conversationId: incident.conversationId,
      senderId: sender._id,
      detectedType: leakage.detectedType,
      reasonCode: leakage.reasonCode,
      content: '',
      maskedContent: maskAllLeakage(leakage.maskedContent || ''),
      action: 'blocked',
      deliveryBlocked: true,
      accountBlocked: false,
      source: 'automatic',
      incidentId: incident._id,
      violationType: leakage.violationType,
      ruleId: leakage.ruleId,
      confidence: leakage.confidence,
      actorRole: sender.role,
      eventKey,
    });
  } catch (error) {
    if (error?.code === 11000) {
      return LeakageLog.findOne({ eventKey });
    }
    throw error;
  }
};

const openIncident = async ({ conversation, sender, customer, provider }) => {
  const existing = await ModerationIncident.findOne({
    conversationId: conversation._id,
    status: { $in: OPEN_STATUSES },
  });
  if (existing) return existing;

  try {
    return await ModerationIncident.create({
      conversationId: conversation._id,
      customerId: customer._id,
      providerId: provider._id,
      initiatorId: sender._id,
      status: 'open',
      resolveAt: new Date(Date.now() + RESOLUTION_WINDOW_MS),
      customerOutcome: 'pending',
      providerOutcome: 'pending',
    });
  } catch (error) {
    if (error?.code === 11000) {
      return ModerationIncident.findOne({
        conversationId: conversation._id,
        status: { $in: OPEN_STATUSES },
      });
    }
    throw error;
  }
};

const outcomeField = (role) => (role === 'customer' ? 'customerOutcome' : 'providerOutcome');

const eventsFor = async (incidentId) =>
  LeakageLog.find({ incidentId }).sort({ createdAt: 1, _id: 1 }).lean();

const decideParticipant = (person, events, now, resolveAt) => {
  const own = events.filter((event) => String(event.senderId) === String(person._id));
  if (own.some((event) => permanentAuthorized(event, person.role))) {
    const ruleId = own.find((event) => permanentAuthorized(event, person.role))?.ruleId;
    return {
      action: 'permanent',
      reason: `High-confidence ${categoryLabel(ruleId)} shared in chat`,
    };
  }
  if ((person.isBanned || person.moderationStatus === 'permanent_block') && own.length === 0) {
    return { action: 'leave', reason: 'Existing permanent block left unchanged' };
  }
  if (own.length === 0) {
    return { action: 'restore', reason: 'No independent qualifying event' };
  }
  if (now.getTime() >= new Date(resolveAt).getTime()) {
    return { action: 'restore', reason: 'No permanent sanction is authorized for this event' };
  }
  return { action: 'wait', reason: 'Waiting for the resolution deadline' };
};

const claimLease = async (incidentId) => {
  const token = randomUUID();
  const now = new Date();
  return ModerationIncident.findOneAndUpdate(
    {
      _id: incidentId,
      status: { $in: OPEN_STATUSES },
      $or: [{ leaseUntil: null }, { leaseUntil: { $lt: now } }, { leaseToken: '' }],
    },
    { $set: { leaseUntil: new Date(now.getTime() + LEASE_MS), leaseToken: token } },
    { new: true },
  );
};

const releaseLease = async (incidentId, token) => {
  await ModerationIncident.updateOne(
    { _id: incidentId, leaseToken: token },
    { $set: { leaseUntil: null, leaseToken: '' } },
  );
};

export const finalizeIncident = async (incidentId, now = new Date()) => {
  const claimed = await claimLease(incidentId);
  if (!claimed) return { skipped: true };
  const leaseToken = claimed.leaseToken;

  try {
    let [events, customer, provider] = await Promise.all([
      eventsFor(claimed._id),
      User.findById(claimed.customerId),
      User.findById(claimed.providerId),
    ]);
    if (customer && provider && String(customer._id) !== String(provider._id)) {
      const held = await ensureBothHeld(claimed, customer, provider);
      noteHoldTransition(claimed, held.customer, held.results[0]);
      noteHoldTransition(claimed, held.provider, held.results[1]);
      if (!held.ready) {
        claimed.status = 'pending_sanctions';
        claimed.pendingActions = [{ action: 'hold' }];
        claimed.leaseUntil = null;
        claimed.leaseToken = '';
        await claimed.save();
        return { skipped: false, status: claimed.status };
      }
      customer = held.customer;
      provider = held.provider;
    }
    if (!claimed.holdNoticesQueued && claimed.status !== 'exception') {
      await ensureIncidentEmails(claimed);
      claimed.holdNoticesQueued = true;
      await claimed.save();
    }
    const pending = [];
    let changed = false;

    for (const person of [customer, provider].filter(Boolean)) {
      const field = outcomeField(person.role);
      if (claimed[field] !== 'pending') continue;
      const decision = decideParticipant(person, events, now, claimed.resolveAt);
      if (decision.action === 'wait') continue;
      try {
        if (decision.action === 'leave') {
          claimed[field] = 'permanent';
          note(claimed, 'left_existing_block', person._id, decision.reason);
          changed = true;
          continue;
        }
        if (decision.action === 'permanent') {
          const result = await applyPermanentBlock(person, claimed, decision.reason);
          if (result.applied) {
            claimed[field] = 'permanent';
            note(claimed, 'permanent_block', person._id, decision.reason);
            await LeakageLog.updateMany(
              { incidentId: claimed._id, senderId: person._id },
              { $set: { accountBlocked: true } },
            );
            changed = true;
          } else if (person.moderationStatus === 'permanent_block' || person.isBanned) {
            claimed[field] = 'permanent';
            if (!(claimed.decisionLog || []).some((entry) => entry.action === 'left_existing_block' && String(entry.userId) === String(person._id))) {
              note(claimed, 'left_existing_block', person._id, 'Existing permanent block left unchanged');
            }
            changed = true;
          }
        } else {
          const released = await releaseTemporaryHold(person._id, claimed, decision.reason);
          if (released.skipped === 'permanent') {
            claimed[field] = 'permanent';
            changed = true;
          } else if (released.applied || released.skipped === 'other_hold' || released.skipped === 'not_held') {
            claimed[field] = 'restored';
            if (released.applied || released.skipped === 'other_hold') {
              note(claimed, 'hold_released', person._id, decision.reason);
            }
            changed = true;
          } else {
            pending.push({ userId: String(person._id), action: decision.action });
          }
        }
      } catch {
        pending.push({ userId: String(person._id), action: decision.action });
      }
    }

    const waiting = [claimed.customerOutcome, claimed.providerOutcome].some((item) => item === 'pending')
      && pending.length === 0
      && now.getTime() < new Date(claimed.resolveAt).getTime();
    const unresolved = pending.length > 0 || waiting;
    claimed.pendingActions = pending;
    if (pending.length > 0) {
      claimed.status = 'pending_sanctions';
    } else if (!waiting) {
      const anyPermanent = claimed.customerOutcome === 'permanent' || claimed.providerOutcome === 'permanent';
      const anyLow = events.some((event) => event.confidence !== 'high');
      claimed.status = anyPermanent && !anyLow ? 'resolved' : 'exception';
      claimed.outcome = anyPermanent ? 'sanctions_applied' : 'holds_released';
      if (!anyPermanent) {
        claimed.exceptionReason = 'No automatic permanent block was authorized.';
      }
      claimed.resolvedAt = new Date();
      note(claimed, claimed.status, null, claimed.exceptionReason || claimed.outcome);
    }
    claimed.leaseUntil = null;
    claimed.leaseToken = '';
    await claimed.save();
    if (changed || !unresolved) {
      await ensureOutcomeEmails(claimed, events);
    }
    return { skipped: false, status: claimed.status };
  } catch (error) {
    await releaseLease(incidentId, leaseToken);
    throw error;
  }
};

const membershipIds = (conversation) =>
  (conversation.participants || []).map((item) => item._id ?? item);

export const commitQualifyingTexts = async ({ sender, conversation, hits }) => {
  const pair = await loadPair(conversation);
  await blockConversation(conversation._id);
  if (!pair) {
    const ids = membershipIds(conversation);
    const people = await User.find({ _id: { $in: ids } }).select('role');
    const customer = people.find((person) => person.role === 'customer');
    const provider = people.find((person) => person.role === 'provider');
    const customerId = customer?._id || ids[0] || sender._id;
    const providerId =
      provider?._id || ids.find((id) => String(id) !== String(customerId)) || customerId;
    const roles = people.map((person) => person.role).join(', ') || 'unknown';
    const incident = await ModerationIncident.create({
      conversationId: conversation._id,
      customerId,
      providerId,
      initiatorId: sender._id,
      status: 'exception',
      resolveAt: new Date(),
      resolvedAt: new Date(),
      outcome: 'role_conflict',
      exceptionReason: `Conversation participants are not one customer and one provider (${roles}).`,
      customerOutcome: 'pending',
      providerOutcome: 'pending',
    });
    for (const item of hits) {
      await rememberEvent({ incident, sender, leakage: item.leakage, content: item.content });
    }
    note(incident, 'exception', sender._id, incident.exceptionReason);
    await incident.save();
    return { incident, senderPermanent: false, senderHeld: false, roleConflict: true };
  }

  const incident = await openIncident({ conversation, sender, customer: pair.customer, provider: pair.provider });
  for (const item of hits) {
    await rememberEvent({ incident, sender, leakage: item.leakage, content: item.content });
  }

  const recorded = await eventsFor(incident._id);
  let reopened = false;
  for (const person of [pair.customer, pair.provider]) {
    const field = outcomeField(person.role);
    const own = recorded.filter((event) => String(event.senderId) === String(person._id));
    if (incident[field] === 'restored' && own.some((event) => permanentAuthorized(event, person.role))) {
      incident[field] = 'pending';
      reopened = true;
    }
  }
  if (reopened) {
    incident.status = 'open';
    incident.resolvedAt = undefined;
    incident.outcome = 'pending';
    await incident.save();
  }

  const held = await ensureBothHeld(incident, pair.customer, pair.provider);
  noteHoldTransition(incident, held.customer, held.results[0]);
  noteHoldTransition(incident, held.provider, held.results[1]);
  if (!held.ready) {
    incident.status = 'pending_sanctions';
    incident.pendingActions = [{ action: 'hold' }];
    await incident.save();
    const senderState = [held.customer, held.provider].find((person) => String(person?._id) === String(sender._id));
    return {
      incident,
      senderPermanent: false,
      senderHeld: senderState?.moderationStatus === 'temporary_hold',
      roleConflict: false,
    };
  }
  await incident.save();
  if (!incident.holdNoticesQueued) {
    await ensureIncidentEmails(incident);
    incident.holdNoticesQueued = true;
    await incident.save();
  }

  await finalizeIncident(incident._id);
  const fresh = await ModerationIncident.findById(incident._id).lean();
  const senderUser = await User.findById(sender._id).select('moderationStatus isBanned role');
  return {
    incident: fresh,
    senderPermanent: senderUser?.moderationStatus === 'permanent_block' || Boolean(senderUser?.isBanned),
    senderHeld: senderUser?.moderationStatus === 'temporary_hold',
    roleConflict: false,
  };
};

export const resolveDueIncidents = async (now = new Date()) => {
  const due = await ModerationIncident.find({ status: { $in: OPEN_STATUSES } }).sort({ resolveAt: 1, _id: 1 }).limit(50);
  for (const incident of due) {
    try {
      await finalizeIncident(incident._id, now);
    } catch {
      // The next sweep retries a leased or failed incident.
    }
  }
};

let sweepTimer;

export const startModerationSweep = () => {
  if (sweepTimer) return;
  const run = () => {
    resolveDueIncidents().catch(() => {
      console.error('Moderation sweep failed');
    });
  };
  sweepTimer = setInterval(run, 60_000);
  sweepTimer.unref?.();
};

export const stopModerationSweep = () => {
  if (!sweepTimer) return;
  clearInterval(sweepTimer);
  sweepTimer = null;
};

const publicEvent = (event) => ({
  id: String(event._id),
  actorId: event.senderId ? String(event.senderId) : null,
  actorRole: event.actorRole || '',
  violationType: event.violationType || '',
  detectedType: event.detectedType || '',
  ruleId: event.ruleId || '',
  reasonCode: event.reasonCode || '',
  confidence: event.confidence || '',
  maskedContent: maskAllLeakage(event.maskedContent || ''),
  createdAt: event.createdAt,
});

const participantView = (user) =>
  user
    ? {
        id: String(user._id),
        name: user.name,
        role: user.role,
        moderationStatus: user.moderationStatus || 'active',
        isBanned: Boolean(user.isBanned),
      }
    : null;

export const presentIncident = async (incident) => {
  const [events, customer, provider, alerts] = await Promise.all([
    eventsFor(incident._id),
    User.findById(incident.customerId).select('name role moderationStatus isBanned'),
    User.findById(incident.providerId).select('name role moderationStatus isBanned'),
    (await import('../models/ModerationAlert.js')).default
      .find({ incidentId: incident._id })
      .select('kind channel status recipientId attemptCount')
      .lean(),
  ]);
  return {
    id: String(incident._id),
    conversationId: String(incident.conversationId),
    initiatorId: String(incident.initiatorId),
    status: incident.status,
    outcome: incident.outcome,
    exceptionReason: incident.exceptionReason || '',
    resolveAt: incident.resolveAt,
    resolvedAt: incident.resolvedAt || null,
    createdAt: incident.createdAt,
    customerOutcome: incident.customerOutcome,
    providerOutcome: incident.providerOutcome,
    customer: participantView(customer),
    provider: participantView(provider),
    events: events.map(publicEvent),
    decisionLog: (incident.decisionLog || []).map((entry) => ({
      at: entry.at,
      action: entry.action,
      userId: entry.userId ? String(entry.userId) : null,
      reason: entry.reason || '',
    })),
    alerts: alerts.map((alert) => ({
      kind: alert.kind,
      channel: alert.channel,
      status: alert.status,
      recipientId: String(alert.recipientId),
      attemptCount: alert.attemptCount,
    })),
  };
};

export const listIncidentsForAdmin = async ({ status, page = 1 } = {}) => {
  const filter = {};
  if (status) filter.status = status;
  const pageSize = 20;
  const skip = (page - 1) * pageSize;
  const [rows, total] = await Promise.all([
    ModerationIncident.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(pageSize).lean(),
    ModerationIncident.countDocuments(filter),
  ]);
  const incidents = [];
  for (const row of rows) incidents.push(await presentIncident(row));
  return { incidents, total, page, pageSize };
};

export const getIncidentForAdmin = async (incidentId, actor) => {
  const incident = await ModerationIncident.findById(incidentId);
  if (!incident) return null;
  await writeAudit({
    adminId: actor?.id || actor?._id,
    action: 'moderation.evidence_view',
    targetType: 'moderation_incident',
    targetId: incident._id,
    metadata: { conversationId: String(incident.conversationId) },
  });
  return presentIncident(incident);
};

export const overrideIncidentAccount = async (incidentId, { userId, action, reason }, actor) => {
  const incident = await ModerationIncident.findById(incidentId);
  if (!incident) return null;
  const user = await User.findById(userId);
  if (!user) return null;
  const allowed = [String(incident.customerId), String(incident.providerId)];
  if (!allowed.includes(String(user._id))) {
    throw new AppError('User is not a participant in this incident', HTTP_STATUS.BAD_REQUEST);
  }

  if (action === 'keep') {
    note(incident, 'admin_keep', user._id, reason);
    await incident.save();
    await writeAudit({
      adminId: actor?.id || actor?._id,
      action: 'moderation.keep',
      targetType: 'user',
      targetId: user._id,
      metadata: { incidentId: String(incident._id), reason },
    });
    return presentIncident(incident);
  }

  if (action === 'restore') {
    if (user.moderationStatus === 'permanent_block' || user.isBanned) {
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            isBanned: false,
            bannedReason: '',
            moderationStatus: 'active',
            moderationReason: '',
            moderationPermanentIncidentId: null,
            moderationHoldIncidentIds: [],
          },
        },
      );
    } else {
      await releaseTemporaryHold(user._id, incident, reason);
      await User.updateOne(
        { _id: user._id, moderationStatus: 'temporary_hold' },
        { $set: { moderationStatus: 'active', moderationReason: '', moderationHoldIncidentIds: [] } },
      );
    }
    const field = outcomeField(user.role);
    if (field && (String(user._id) === String(incident.customerId) || String(user._id) === String(incident.providerId))) {
      incident[field] = 'restored';
    }
    note(incident, 'admin_restore', user._id, reason);
    incident.notificationVersion += 1;
    await incident.save();
    await writeAudit({
      adminId: actor?.id || actor?._id,
      action: 'user.unban',
      targetType: 'user',
      targetId: user._id,
      currentState: { moderationStatus: 'active', isBanned: false },
      metadata: { incidentId: String(incident._id), reason, conversationReopened: false },
    });
    const events = await eventsFor(incident._id);
    await ensureOutcomeEmails(incident, events);
    return presentIncident(incident);
  }

  if (action === 'permanent') {
    await applyPermanentBlock(user, incident, reason);
    const field = String(user._id) === String(incident.customerId) ? 'customerOutcome' : 'providerOutcome';
    incident[field] = 'permanent';
    note(incident, 'admin_permanent', user._id, reason);
    incident.notificationVersion += 1;
    await incident.save();
    await writeAudit({
      adminId: actor?.id || actor?._id,
      action: 'user.ban',
      targetType: 'user',
      targetId: user._id,
      metadata: { incidentId: String(incident._id), reason },
    });
    const events = await eventsFor(incident._id);
    await ensureOutcomeEmails(incident, events);
    return presentIncident(incident);
  }

  return presentIncident(incident);
};

export const reopenConversation = async (conversationId, { reason }, actor) => {
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) return null;
  const previous = conversation.isBlocked;
  conversation.isBlocked = false;
  conversation.blockedReason = '';
  await conversation.save();
  await writeAudit({
    adminId: actor?.id || actor?._id,
    action: 'moderation.reopen_conversation',
    targetType: 'conversation',
    targetId: conversation._id,
    previousState: { isBlocked: previous },
    currentState: { isBlocked: false },
    metadata: { reason },
  });
  return { id: String(conversation._id), isBlocked: false };
};
