const socketsByUser = new Map();

const keyFor = (userId) => String(userId);

export const trackProviderSocket = (userId, socketId) => {
  const key = keyFor(userId);
  const id = String(socketId || '');
  if (!key || !id) return 0;
  let sockets = socketsByUser.get(key);
  if (!sockets) {
    sockets = new Set();
    socketsByUser.set(key, sockets);
  }
  sockets.add(id);
  return sockets.size;
};

export const releaseProviderSocket = (userId, socketId) => {
  const key = keyFor(userId);
  const sockets = socketsByUser.get(key);
  if (!sockets) return 0;
  sockets.delete(String(socketId || ''));
  if (sockets.size === 0) {
    socketsByUser.delete(key);
    return 0;
  }
  return sockets.size;
};

export const connectedProviderSocketCount = (userId) => socketsByUser.get(keyFor(userId))?.size ?? 0;

export const resetProviderSocketsForTests = () => {
  socketsByUser.clear();
};
