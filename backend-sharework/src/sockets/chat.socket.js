import User from '../models/User.js';
import { releaseProviderSocket, trackProviderSocket } from './providerPresence.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { ONLINE_STATUSES } from '../constants/schemaEnums.js';
import * as conversationService from '../services/conversation.service.js';
import * as providerService from '../services/provider.service.js';
import { AppError } from '../utils/AppError.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { accountRestriction, assertAccountAvailable } from '../services/leakage.service.js';
import { emitToConversationExcept } from '../config/socketRegistry.js';
import { maskAllLeakage } from '../utils/leakageDetection.js';
import { objectIdSchema } from '../validations/user.validation.js';

export const CHAT_CLIENT_EVENTS = Object.freeze([
  'join_conversation',
  'send_message',
  'typing',
  'update_online_status',
]);

export const CHAT_SERVER_EVENTS = Object.freeze([
  'new_message',
  'agreement_created',
  'agreement_completed',
  'escrow_funded',
  'deliverable_submitted',
  'payment_released',
  'online_status',
  'typing',
]);

export const parseConversationId = (payload) => {
  const conversationId = typeof payload === 'string' || payload == null ? payload : payload.conversationId;
  const parsed = objectIdSchema.safeParse(conversationId);

  if (!parsed.success) {
    throw new AppError('Invalid identifier', HTTP_STATUS.BAD_REQUEST);
  }

  return parsed.data;
};

export const toSafeSocketError = (error) => ({
  message: maskAllLeakage(error?.message || 'Request failed'),
  code: error?.details?.code || 'REQUEST_FAILED',
  accountBlocked: Boolean(error?.details?.accountBlocked),
  accountHeld: Boolean(error?.details?.accountHeld),
  conversationBlocked: Boolean(error?.details?.conversationBlocked),
});

const authenticateSocket = async (socket, next) => {
  const headerToken = socket.handshake.headers?.authorization;
  const authToken = socket.handshake.auth?.token;
  const token =
    authToken ||
    (typeof headerToken === 'string' && headerToken.startsWith('Bearer ')
      ? headerToken.slice(7)
      : null);

  if (!token) {
    next(new Error('Authentication required'));
    return;
  }

  try {
    const payload = verifyAccessToken(token);
    if (!payload?.userId) {
      next(new Error('Authentication required'));
      return;
    }

    const user = await User.findById(payload.userId);
    const restriction = accountRestriction(user);
    if (!user || restriction) {
      next(new Error(restriction?.message || 'Authentication required'));
      return;
    }

    if (!user.isVerified) {
      next(new Error('Email verification required'));
      return;
    }

    socket.userId = String(user._id);
    socket.userRole = user.role;
    next();
  } catch {
    next(new Error('Authentication required'));
  }
};

const assertLiveSocket = async (socket) => {
  const user = await User.findById(socket.userId).select('role isBanned moderationStatus');
  assertAccountAvailable(user);
};

export const handleJoinConversation = async (socket, payload) => {
  await assertLiveSocket(socket);
  const conversationId = parseConversationId(payload);
  await conversationService.getConversationForParticipant(conversationId, socket.userId);
  socket.join(String(conversationId));
  return conversationId;
};

export const handleSendMessage = async (socket, payload = {}) => {
  await assertLiveSocket(socket);
  const conversationId = parseConversationId(payload);
  if (payload.type === 'file' || payload.fileUrl) {
    throw new AppError('File messages must be uploaded over HTTP', HTTP_STATUS.BAD_REQUEST);
  }

  return conversationService.sendMessage(socket.userId, conversationId, {
    type: payload.type ?? 'text',
    content: payload.content,
  });
};

export const handleTyping = async (socket, payload = {}) => {
  await assertLiveSocket(socket);
  const conversationId = parseConversationId(payload);
  await conversationService.getConversationForParticipant(conversationId, socket.userId);
  return {
    conversationId,
    userId: socket.userId,
    isTyping: Boolean(payload.isTyping),
  };
};

export const handleUpdateOnlineStatus = async (socket, payload = {}) => {
  await assertLiveSocket(socket);
  const status = payload.status ?? payload.onlineStatus;

  if (!ONLINE_STATUSES.includes(status)) {
    throw new AppError('Invalid online status', HTTP_STATUS.BAD_REQUEST);
  }

  if (socket.userRole !== 'provider') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  return providerService.toggleOnlineStatus(socket.userId, { onlineStatus: status });
};

export const handleProviderDisconnect = async (socket, io) => {
  if (socket.userRole !== 'provider' || !socket.userId) return;
  const remaining = releaseProviderSocket(socket.userId, socket.id);
  if (remaining > 0) return;

  try {
    await providerService.toggleOnlineStatus(socket.userId, { onlineStatus: 'offline' }, { systemOffline: true });
  } catch {
    io?.emit?.('online_status', { userId: socket.userId, status: 'offline' });
  }
};

export const registerChatHandlers = (io) => {
  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    if (socket.userRole === 'provider' && socket.userId) {
      trackProviderSocket(socket.userId, socket.id);
    }

    const rejectAction = (socket, error) => {
      const safe = toSafeSocketError(error);
      socket.emit('error', safe);
      if (safe.accountBlocked || safe.accountHeld) socket.disconnect(true);
      return safe;
    };

    socket.on('join_conversation', async (payload) => {
      try {
        await handleJoinConversation(socket, payload);
      } catch (error) {
        rejectAction(socket, error);
      }
    });

    socket.on('send_message', async (payload = {}, ack) => {
      try {
        const result = await handleSendMessage(socket, payload);
        if (typeof ack === 'function') ack({ ok: true, message: result?.message ?? null });
      } catch (error) {
        const safe = rejectAction(socket, error);
        if (typeof ack === 'function') ack({ ok: false, ...safe });
      }
    });

    socket.on('typing', async (payload = {}) => {
      try {
        const typing = await handleTyping(socket, payload);
        emitToConversationExcept(socket, typing.conversationId, 'typing', {
          userId: typing.userId,
          isTyping: typing.isTyping,
        });
      } catch (error) {
        rejectAction(socket, error);
      }
    });

    socket.on('update_online_status', async (payload = {}) => {
      try {
        await handleUpdateOnlineStatus(socket, payload);
      } catch (error) {
        rejectAction(socket, error);
      }
    });

    socket.on('disconnect', () => {
      void handleProviderDisconnect(socket, io);
    });
  });
};
