import { api } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { clearChatNotice, resolveChatNavigation, type ChatTarget } from "@/lib/chat-target";
import { markConversationReadLocally, reloadInbox } from "@/lib/inbox";
import type { ExpressConversation } from "@/lib/express";

// Peer lookup and per-thread unread counts live with the chat notification model.
export { conversationUnread as unreadFor, otherParticipant } from "@/lib/chat-notifications";

export type ConnectionRequestView = {
  id: string;
  status: "pending" | "connecting" | "connected" | "failed";
  chatReady: boolean;
  availability: string;
  serviceName: string;
  conversationId: string;
};

export type ChatStartResponse = {
  conversation: ExpressConversation;
  connectionRequest: ConnectionRequestView;
  notice: string;
};

export async function startConversation(providerId: string, gigId?: string) {
  const result = await api<ChatStartResponse>("/api/connection-requests", {
    method: "POST",
    body: JSON.stringify({
      providerId,
      ...(gigId ? { gigId } : {}),
    }),
  });
  void reloadInbox(getSession()?.user.id).catch(() => undefined);
  return result;
}

export function publishChatResult(result: ChatStartResponse) {
  const outcome = resolveChatNavigation(result);
  if (outcome.kind === "messages") clearChatNotice();
  return outcome;
}

export async function resumeChatTarget(target: ChatTarget) {
  const result = await startConversation(target.providerId, target.gigId);
  return publishChatResult(result);
}

/**
 * Mark a thread read: clears the count for this user on the server, drops the bell
 * entry straight away, then reconciles with a forced inbox refresh. Safe to call
 * repeatedly (opening a thread, or a message landing in the thread on screen).
 */
export async function markThreadRead(conversationId: string, userId?: string | null) {
  if (!conversationId || !userId) return;
  markConversationReadLocally(userId, conversationId);

  try {
    await api(`/api/conversations/${conversationId}/read`, { method: "POST" });
  } catch {
    /* the forced refresh below restores the server count if the call failed */
  }

  await reloadInbox(userId).catch(() => undefined);
}
