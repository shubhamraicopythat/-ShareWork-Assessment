import ConnectionRequest, {
  OPEN_CONNECTION_REQUEST_STATUSES,
} from '../models/ConnectionRequest.js';
import ConnectionRequestNotification from '../models/ConnectionRequestNotification.js';
import ProviderOnlineNotification from '../models/ProviderOnlineNotification.js';
import Gig from '../models/Gig.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import { DISCOVERY_PAGE_SIZE } from '../constants/pagination.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { writeAudit } from './audit.service.js';
import { createConversation } from './conversation.service.js';

/**
 * Connection requests are a separate lead from Conversation.
 * One open request (pending or connecting) is reused per customer-provider pair.
 * A new request is allowed only after the previous one is connected or failed.
 * Conversation reuse is unchanged: createConversation still keeps one thread per pair.
 *
 * Status:
 * pending    provider is not online (offline, busy, or presence unknown)
 * connecting provider is online and the existing chat can be opened
 * connected  admin confirmed the connection; never set just because a thread exists
 * failed     admin closed the request
 *
 * There is no background worker. A pending request stays pending until the customer
 * clicks Chat again while the provider is online, or an admin changes the status.
 * Opening the conversation does not mark the request connected.
 * Customer connection-request mail is not sent. Admin new-request mail still is.
 * Provider email is not sent here. First-contact mail still covers the first customer message.
 */

const ADMIN_TRANSITIONS = Object.freeze({
  pending: new Set(['connecting', 'connected', 'failed']),
  connecting: new Set(['pending', 'connected', 'failed']),
  connected: new Set(),
  failed: new Set(),
});

const SYSTEM_TRANSITIONS = Object.freeze({
  pending: new Set(['connecting']),
  connecting: new Set(['pending']),
});

const errorCode = (error) => error?.code ?? error?.cause?.code;

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const safeReason = (reason) => String(reason || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300);

const routingFor = (snapshot) => {
  if (snapshot === 'online') return 'provider_online';
  if (snapshot === 'unknown') return 'presence_unknown';
  return 'provider_unavailable';
};

const statusFor = (snapshot) => (snapshot === 'online' ? 'connecting' : 'pending');

const customerEventFor = (status) =>
  status === 'pending' ? 'customer_pending' : 'customer_confirmation';

export const customerNoticeFor = (request) => {
  if (request.status === 'pending') {
    return 'Your request has been received. The Provider is currently unavailable, so your request is pending. We’ll update you when the connection status changes.';
  }
  if (request.status === 'connecting') {
    return 'Your request has been received. The provider is online and your conversation is open. This does not mean the provider has accepted or started the chat.';
  }
  if (request.status === 'failed') {
    return 'This connection request could not be completed.';
  }
  return 'This connection request is marked connected.';
};

const readAvailability = async (providerId) => {
  const profile = await ProviderProfile.findOne({ userId: providerId })
    .select('availability.onlineStatus')
    .lean();
  const snapshot = profile?.availability?.onlineStatus;
  if (snapshot === 'online' || snapshot === 'offline' || snapshot === 'busy') {
    return snapshot;
  }
  return 'unknown';
};

const loadServiceName = async (gigId) => {
  if (!gigId) return '';
  const gig = await Gig.findById(gigId).select('title').lean();
  return gig?.title ? String(gig.title).slice(0, 120) : '';
};

const findOpenRequest = (customerId, providerId) =>
  ConnectionRequest.findOne({
    customerId,
    providerId,
    status: { $in: OPEN_CONNECTION_REQUEST_STATUSES },
  }).sort({ createdAt: 1, _id: 1 });

const pushHistory = (request, status, source, reason) => {
  request.statusHistory.push({
    status,
    at: new Date(),
    source,
    reason: safeReason(reason),
  });
  request.markModified('statusHistory');
};

const applyStatus = (request, nextStatus, { source, reason = '' }) => {
  const allowed = source === 'admin' ? ADMIN_TRANSITIONS : SYSTEM_TRANSITIONS;
  if (!allowed[request.status]?.has(nextStatus)) {
    throw new AppError('Invalid connection request status change', HTTP_STATUS.CONFLICT);
  }

  request.status = nextStatus;
  if (nextStatus === 'connected') request.connectedAt = new Date();
  if (nextStatus === 'failed') {
    request.failedAt = new Date();
    request.failureReason = safeReason(reason);
  }
  pushHistory(request, nextStatus, source, reason);
};

const syncOpenRequest = async (request) => {
  const snapshot = await readAvailability(request.providerId);
  const nextStatus = statusFor(snapshot);
  request.availabilitySnapshot = snapshot;
  request.routing = routingFor(snapshot);
  if (nextStatus !== request.status) {
    applyStatus(request, nextStatus, { source: 'system' });
  }
  await request.save();
  return request;
};

const partyName = (user) => user?.name || 'Unknown';

export const toCustomerConnectionRequest = (request) => ({
  id: String(request._id),
  status: request.status,
  availability: request.availabilitySnapshot,
  routing: request.routing,
  chatReady: request.status === 'connecting',
  serviceName: request.serviceName || '',
  providerId: String(request.providerId),
  gigId: request.gigId ? String(request.gigId) : '',
  conversationId: request.conversationId ? String(request.conversationId) : '',
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
});

const toListItem = (request) => ({
  id: String(request._id),
  status: request.status,
  availability: request.availabilitySnapshot,
  routing: request.routing,
  serviceName: request.serviceName || '',
  chatReady: request.status === 'connecting',
  customer: {
    id: String(request.customerId?._id ?? request.customerId),
    name: partyName(request.customerId),
    email: request.customerId?.email || '',
  },
  provider: {
    id: String(request.providerId?._id ?? request.providerId),
    name: partyName(request.providerId),
    email: request.providerId?.email || '',
  },
  gigId: request.gigId ? String(request.gigId) : '',
  conversationId: request.conversationId ? String(request.conversationId) : '',
  failureReason: request.failureReason || '',
  createdAt: request.createdAt,
  updatedAt: request.updatedAt,
  connectedAt: request.connectedAt ?? null,
  failedAt: request.failedAt ?? null,
});

export const openConnectionRequest = async (requester, { providerId, gigId }) => {
  if (requester.role !== 'customer') {
    throw new AppError('Only a customer can start a connection request', HTTP_STATUS.FORBIDDEN);
  }

  const conversationResult = await createConversation(requester, {
    providerId,
    ...(gigId ? { gigId } : {}),
  });
  const conversation = conversationResult.conversation;
  const existing = await findOpenRequest(requester.id, providerId);

  if (existing) {
    if (!existing.conversationId) existing.conversationId = conversation.id;
    const request = await syncOpenRequest(existing);
    return { request, conversation, notify: false, created: false };
  }

  const snapshot = await readAvailability(providerId);
  const status = statusFor(snapshot);
  const serviceName = await loadServiceName(gigId);
  const now = new Date();

  try {
    const request = await ConnectionRequest.create({
      customerId: requester.id,
      providerId,
      ...(gigId ? { gigId } : {}),
      conversationId: conversation.id,
      serviceName,
      status,
      initialStatus: status,
      availabilitySnapshot: snapshot,
      routing: routingFor(snapshot),
      customerEvent: customerEventFor(status),
      failureReason: '',
      statusHistory: [{ status, at: now, source: 'system', reason: '' }],
    });
    return { request, conversation, notify: true, created: true };
  } catch (error) {
    if (errorCode(error) !== 11000) throw error;
    const winner = await findOpenRequest(requester.id, providerId);
    if (!winner) throw error;
    return { request: winner, conversation, notify: false, created: false };
  }
};

const buildListFilter = async ({ status, q, from, to }) => {
  const filter = {};
  if (status) filter.status = status;
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lte = to;
  }
  if (!q) return filter;

  const pattern = new RegExp(escapeRegex(q), 'i');
  const people = await User.find({
    role: { $in: ['customer', 'provider'] },
    $or: [{ name: pattern }, { email: pattern }],
  })
    .select('_id')
    .lean();
  const ids = people.map((person) => person._id);
  const clauses = [{ customerId: { $in: ids } }, { providerId: { $in: ids } }];
  if (/^[a-f0-9]{24}$/i.test(q)) clauses.push({ _id: q });
  filter.$or = clauses;
  return filter;
};

export const listConnectionRequests = async ({ status, q, from, to, page = 1 } = {}) => {
  const filter = await buildListFilter({ status, q, from, to });
  const skip = (page - 1) * DISCOVERY_PAGE_SIZE;
  const [requests, total] = await Promise.all([
    ConnectionRequest.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(DISCOVERY_PAGE_SIZE)
      .populate({ path: 'customerId', select: 'name email' })
      .populate({ path: 'providerId', select: 'name email' })
      .lean(),
    ConnectionRequest.countDocuments(filter),
  ]);

  return {
    requests: requests.map(toListItem),
    total,
    page,
    pageSize: DISCOVERY_PAGE_SIZE,
  };
};

export const getConnectionRequest = async (requestId) => {
  const request = await ConnectionRequest.findById(requestId)
    .populate({ path: 'customerId', select: 'name email' })
    .populate({ path: 'providerId', select: 'name email' })
    .lean();

  if (!request) {
    throw new AppError('Connection request not found', HTTP_STATUS.NOT_FOUND);
  }

  const [notifications, onlineNotifications, profile] = await Promise.all([
    ConnectionRequestNotification.find({ requestId: request._id })
      .sort({ createdAt: 1, _id: 1 })
      .select('event status attemptCount recoveryClosed recipientEmail resendMessageId')
      .lean(),
    ProviderOnlineNotification.find({ requestId: request._id })
      .sort({ createdAt: 1, _id: 1 })
      .select('status attemptCount recoveryClosed recipientEmail')
      .lean(),
    ProviderProfile.findOne({ userId: request.providerId?._id ?? request.providerId })
      .select('availability.onlineStatus')
      .lean(),
  ]);

  const current = profile?.availability?.onlineStatus;
  return {
    request: {
      ...toListItem(request),
      initialStatus: request.initialStatus,
      customerEvent: request.customerEvent,
      currentAvailability:
        current === 'online' || current === 'offline' || current === 'busy' ? current : 'unknown',
      statusHistory: (request.statusHistory ?? []).map((entry) => ({
        status: entry.status,
        at: entry.at,
        source: entry.source,
        reason: entry.reason || '',
      })),
      allowedTransitions: [...(ADMIN_TRANSITIONS[request.status] ?? [])],
    },
    notifications: [
      ...notifications.map((item) => ({
        id: String(item._id),
        event: item.event,
        status: item.status,
        attemptCount: item.attemptCount,
        recoveryClosed: Boolean(item.recoveryClosed),
        recipientEmail: item.recipientEmail,
      })),
      ...onlineNotifications.map((item) => ({
        id: String(item._id),
        event: 'admin_provider_online',
        status: item.status,
        attemptCount: item.attemptCount,
        recoveryClosed: Boolean(item.recoveryClosed),
        recipientEmail: item.recipientEmail,
      })),
    ],
  };
};

export const updateConnectionRequestStatus = async (actor, requestId, { status, reason }) => {
  const request = await ConnectionRequest.findById(requestId);
  if (!request) {
    throw new AppError('Connection request not found', HTTP_STATUS.NOT_FOUND);
  }

  const previous = request.status;
  applyStatus(request, status, { source: 'admin', reason });
  await request.save();
  await writeAudit({
    adminId: actor?.id,
    action: 'connection_request.update_status',
    targetType: 'connection_request',
    targetId: request._id,
    previousState: { status: previous },
    currentState: { status: request.status, failureReason: request.failureReason || '' },
  });

  return getConnectionRequest(request._id);
};
