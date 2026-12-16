import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/token";
import type { ExpressConversation } from "@/lib/express";

export type InboxPayload = { conversations: ExpressConversation[] };

type Listener = () => void;

let cache: InboxPayload | null = null;
let cacheUserId: string | null = null;
let inflight: Promise<InboxPayload> | null = null;
const listeners = new Set<Listener>();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeInbox(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInboxSnapshot(): InboxPayload | null {
  return cache;
}

export function clearInboxCache() {
  cache = null;
  cacheUserId = null;
  inflight = null;
  emit();
}

/** Shared conversations fetch — dedupes AppShell, ChatSocketGate, and Messages. */
export async function fetchInbox(userId: string | undefined | null, force = false): Promise<InboxPayload> {
  if (!userId || !getAccessToken()) {
    clearInboxCache();
    return { conversations: [] };
  }

  if (!force && cache && cacheUserId === userId) {
    return cache;
  }

  if (!force && inflight && cacheUserId === userId) {
    return inflight;
  }

  cacheUserId = userId;
  inflight = api<InboxPayload>("/api/conversations")
    .then((res) => {
      const value: InboxPayload = {
        conversations: Array.isArray(res.conversations) ? res.conversations : [],
      };
      cache = value;
      emit();
      return value;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export async function reloadInbox(userId: string | undefined | null): Promise<InboxPayload> {
  return fetchInbox(userId, true);
}

/**
 * Drop a thread's unread count locally the moment the user reads it, so the bell
 * entry disappears before the server round trip finishes. The forced reload that
 * follows every read replaces this snapshot with the server value.
 */
export function markConversationReadLocally(
  userId: string | undefined | null,
  conversationId: string,
): boolean {
  if (!userId || !conversationId) return false;
  if (!cache || cacheUserId !== userId) return false;

  const target = cache.conversations.find((item) => item.id === conversationId);
  if (!target || Number(target.unreadCount?.[userId] ?? 0) === 0) return false;

  const conversations = cache.conversations.map((item) =>
    item.id === conversationId
      ? { ...item, unreadCount: { ...(item.unreadCount ?? {}), [userId]: 0 } }
      : item,
  );
  cache = { ...cache, conversations };
  emit();
  return true;
}
