import User from '../models/User.js';

let io;

const accountIsRestricted = (user) =>
  !user ||
  user.isBanned ||
  user.moderationStatus === 'temporary_hold' ||
  user.moderationStatus === 'permanent_block';

const deliverIfAllowed = async (socket, event, payload) => {
  try {
    const user = await User.findById(socket.userId).select('moderationStatus isBanned');
    if (accountIsRestricted(user)) {
      socket.disconnect(true);
      return;
    }
    socket.emit(event, payload);
  } catch {
    socket.disconnect(true);
  }
};

const roomSockets = (conversationId) => {
  const rooms = io?.sockets?.adapter?.rooms;
  if (!rooms || typeof rooms.get !== 'function') return null;
  const room = rooms.get(String(conversationId));
  if (!room) return null;
  const connected = io.sockets?.sockets;
  if (!connected || typeof connected.get !== 'function') return null;
  const sockets = [];
  for (const socketId of room) {
    const socket = connected.get(socketId);
    if (socket) sockets.push(socket);
  }
  return sockets;
};

export const setIo = (instance) => {
  io = instance;
};

export const getIo = () => {
  if (!io) {
    throw new Error('Socket.io has not been initialized');
  }

  return io;
};

export const getIoOrNull = () => io ?? null;

export const emitToConversation = (conversationId, event, payload) => {
  if (!io || !conversationId) {
    return;
  }

  const sockets = roomSockets(conversationId);
  if (!sockets) {
    io.to(String(conversationId)).emit(event, payload);
    return;
  }
  for (const socket of sockets) void deliverIfAllowed(socket, event, payload);
};

export const emitToConversationExcept = (exceptSocket, conversationId, event, payload) => {
  if (!io || !conversationId) return;
  const sockets = roomSockets(conversationId);
  if (!sockets) {
    exceptSocket.to(String(conversationId)).emit(event, payload);
    return;
  }
  for (const socket of sockets) {
    if (socket.id === exceptSocket.id) continue;
    void deliverIfAllowed(socket, event, payload);
  }
};

const SOCKET_RECHECK_MS = 15_000;

export const recheckConnectedSockets = async (target = io) => {
  const connected = target?.sockets?.sockets;
  if (!connected || typeof connected.values !== 'function') return 0;
  const sockets = [...connected.values()].filter((socket) => socket?.userId);
  if (sockets.length === 0) return 0;

  const ids = [...new Set(sockets.map((socket) => String(socket.userId)))];
  const users = await User.find({ _id: { $in: ids } }).select('_id moderationStatus isBanned').lean();
  const byId = new Map(users.map((user) => [String(user._id), user]));
  let count = 0;
  for (const socket of sockets) {
    if (!accountIsRestricted(byId.get(String(socket.userId)))) continue;
    count += 1;
    try {
      socket.disconnect(true);
    } catch {
      // A closed socket must not stop the recheck.
    }
  }
  return count;
};

let socketSweep;

export const startSocketRestrictionSweep = () => {
  if (socketSweep) return;
  const run = () => {
    recheckConnectedSockets().catch(() => {
      console.error('Socket restriction sweep failed');
    });
  };
  socketSweep = setInterval(run, SOCKET_RECHECK_MS);
  socketSweep.unref?.();
};

export const stopSocketRestrictionSweep = () => {
  if (!socketSweep) return;
  clearInterval(socketSweep);
  socketSweep = null;
};

export const disconnectUserSockets = (userId) => {
  if (!io || !userId) return 0;
  const sockets = io.sockets?.sockets;
  if (!sockets) return 0;

  let count = 0;
  for (const socket of sockets.values()) {
    if (String(socket.userId) !== String(userId)) continue;
    count += 1;
    try {
      socket.disconnect(true);
    } catch {
      // A closed socket must not stop the ban.
    }
  }
  return count;
};
