import HourlyHiringRequest from '../models/HourlyHiringRequest.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import { providerApprovalHidden } from '../constants/providerApproval.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { toSafeHourlyHiringRequest } from '../utils/safeUser.js';
import { createConversation } from './conversation.service.js';
import { notifyUser } from './notification.service.js';

const PLATFORM_CURRENCY = 'INR';

const roundMoney = (value) => Math.round(Number(value) * 100) / 100;

const loadRequest = async (id) => {
  const request = await HourlyHiringRequest.findById(id);

  if (!request) {
    throw new AppError('Hourly hiring request not found', HTTP_STATUS.NOT_FOUND);
  }

  return request;
};

const assertParticipant = (request, userId) => {
  const isCustomer = String(request.customerId) === String(userId);
  const isProvider = String(request.providerId) === String(userId);

  if (!isCustomer && !isProvider) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  return { isCustomer, isProvider };
};

/** Both names on a request, so either side can read the list without extra calls. */
const loadParties = async (requests) => {
  const ids = new Set();
  for (const request of requests) {
    ids.add(String(request.customerId));
    ids.add(String(request.providerId));
  }

  const users = await User.find({ _id: { $in: [...ids] } })
    .select('name avatar')
    .lean();

  return new Map(users.map((user) => [String(user._id), user]));
};

const view = (request, parties) =>
  toSafeHourlyHiringRequest(request, {
    provider: parties.get(String(request.providerId)),
    customer: parties.get(String(request.customerId)),
  });

const notify = async (payload) => {
  try {
    await notifyUser(payload);
  } catch {
    // A missing notification must never roll back a saved hiring request.
  }
};

const STATUS_TRANSITIONS = Object.freeze({
  customer: {
    pending: ['cancelled'],
    accepted: ['cancelled'],
  },
  provider: {
    pending: ['accepted', 'rejected'],
    accepted: ['completed'],
  },
});

export const createHourlyHiringRequest = async (requester, payload) => {
  if (requester.role !== 'customer') {
    throw new AppError('Only a customer can hire a provider', HTTP_STATUS.FORBIDDEN);
  }

  if (String(requester.id) === String(payload.providerId)) {
    throw new AppError('Invalid provider', HTTP_STATUS.BAD_REQUEST);
  }

  const provider = await User.findById(payload.providerId);

  if (
    !provider ||
    provider.role !== 'provider' ||
    provider.isBanned ||
    providerApprovalHidden(provider)
  ) {
    throw new AppError('Provider not found', HTTP_STATUS.NOT_FOUND);
  }

  const profile = await ProviderProfile.findOne({ userId: provider._id }).lean();
  const pricing = profile?.hourlyPricing;

  if (!pricing?.enabled || !(Number(pricing.rate) > 0)) {
    throw new AppError('This provider does not accept hourly engagements.', HTTP_STATUS.BAD_REQUEST);
  }

  // Snapshot: later edits to the provider's profile never change this request.
  const hourlyRate = roundMoney(pricing.rate);
  const currency = pricing.currency || PLATFORM_CURRENCY;
  const estimatedTotal = roundMoney(hourlyRate * Number(payload.estimatedHours));

  let conversationId = payload.conversationId ?? null;

  if (!conversationId) {
    try {
      const { conversation } = await createConversation(
        { id: requester.id, role: requester.role },
        { providerId: String(provider._id) },
      );
      conversationId = conversation?.id ?? null;
    } catch {
      // The request stands on its own; chat stays available from the provider profile.
      conversationId = null;
    }
  }

  const request = await HourlyHiringRequest.create({
    customerId: requester.id,
    providerId: provider._id,
    ...(conversationId ? { conversationId } : {}),
    engagementType: 'hourly',
    hourlyRate,
    currency,
    estimatedHours: payload.estimatedHours,
    estimatedTotal,
    workDescription: payload.workDescription,
    expectedDuration: payload.expectedDuration,
    status: 'pending',
  });

  await notify({
    userId: provider._id,
    type: 'system',
    title: 'New hourly hiring request',
    message: `A customer requested ${payload.estimatedHours} hour(s) at ${currency} ${hourlyRate}/hour.`,
    link: '/hourly',
  });

  const parties = await loadParties([request]);
  return { request: view(request, parties) };
};

export const listHourlyHiringRequests = async (user) => {
  const filter = user.role === 'provider' ? { providerId: user.id } : { customerId: user.id };
  const requests = await HourlyHiringRequest.find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  const parties = await loadParties(requests);

  return {
    requests: requests.map((request) => view(request, parties)),
  };
};

export const updateHourlyHiringStatus = async (user, id, { status }) => {
  const request = await loadRequest(id);
  const { isCustomer, isProvider } = assertParticipant(request, user.id);
  const side = isProvider ? 'provider' : 'customer';

  if (request.status === status) {
    const parties = await loadParties([request]);
    return { request: view(request, parties) };
  }

  const allowed = STATUS_TRANSITIONS[side][request.status] ?? [];

  if (!allowed.includes(status)) {
    throw new AppError(
      `A ${request.status} hourly request cannot move to ${status}.`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  request.status = status;
  request.respondedAt = new Date();
  await request.save();

  const otherId = isProvider ? request.customerId : request.providerId;
  await notify({
    userId: otherId,
    type: 'system',
    title: `Hourly request ${status}`,
    message: `The hourly hiring request for ${request.estimatedHours} hour(s) is now ${status}.`,
    link: '/hourly',
  });

  const parties = await loadParties([request]);
  return { request: view(request, parties) };
};

/** Providers record hours; the customer approves them. No payment is created here. */
export const addHourlyTimeEntry = async (user, id, payload) => {
  const request = await loadRequest(id);

  if (String(request.providerId) !== String(user.id)) {
    throw new AppError('Only the provider can record hours', HTTP_STATUS.FORBIDDEN);
  }

  if (request.status !== 'accepted') {
    throw new AppError('Hours can be recorded once the request is accepted.', HTTP_STATUS.BAD_REQUEST);
  }

  request.timeEntries.push({
    hours: payload.hours,
    note: payload.note ?? '',
    workedOn: payload.workedOn ?? new Date(),
    status: 'pending',
    submittedAt: new Date(),
  });
  await request.save();

  await notify({
    userId: request.customerId,
    type: 'system',
    title: 'Hours submitted for approval',
    message: `${payload.hours} hour(s) were recorded on your hourly engagement.`,
    link: '/hourly',
  });

  const parties = await loadParties([request]);
  return { request: view(request, parties) };
};

export const decideHourlyTimeEntry = async (user, id, entryId, { status }) => {
  const request = await loadRequest(id);

  if (String(request.customerId) !== String(user.id)) {
    throw new AppError('Only the customer can approve hours', HTTP_STATUS.FORBIDDEN);
  }

  const entry = request.timeEntries.id(entryId);

  if (!entry) {
    throw new AppError('Time entry not found', HTTP_STATUS.NOT_FOUND);
  }

  if (entry.status !== 'pending') {
    throw new AppError('This time entry was already decided.', HTTP_STATUS.CONFLICT);
  }

  entry.status = status;
  entry.decidedAt = new Date();
  await request.save();

  await notify({
    userId: request.providerId,
    type: 'system',
    title: `Hours ${status}`,
    message: `${entry.hours} hour(s) were ${status} by the customer.`,
    link: '/hourly',
  });

  const parties = await loadParties([request]);
  return { request: view(request, parties) };
};
