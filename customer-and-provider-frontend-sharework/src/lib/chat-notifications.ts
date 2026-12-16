import type { ExpressConversation, ExpressParticipant } from "@/lib/express";

/**
 * Chat notifications are derived from the conversation list instead of stored as
 * separate notification rows. `Conversation.unreadCount[userId]` is the single
 * source of truth, so a thread can never produce more than one bell entry and the
 * count is always the number of messages still waiting to be read in that chat.
 *
 * Keep this file dependency-free: it is exercised directly by tests/chat-notifications.mjs.
 */
export type ChatNotification = {
  /** Stable per-conversation id so React keys never collide or duplicate. */
  id: string;
  conversationId: string;
  name: string;
  avatar?: string;
  lastMessage: string;
  count: number;
  lastMessageAt: string;
};

export function otherParticipant(
  conversation: ExpressConversation | null | undefined,
  userId?: string,
): ExpressParticipant | null {
  const people = conversation?.participants ?? [];
  return people.find((p) => p.id && p.id !== userId) ?? people[0] ?? null;
}

/** Messages in one thread still waiting for this user to read them. */
export function conversationUnread(
  conversation: ExpressConversation | null | undefined,
  userId?: string,
): number {
  if (!conversation || !userId) return 0;
  const value = Number(conversation.unreadCount?.[userId] ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Total unread messages across every chat — the number on the bell badge. */
export function chatUnreadTotal(
  conversations: ExpressConversation[] | null | undefined,
  userId?: string,
): number {
  return (conversations ?? []).reduce((sum, item) => sum + conversationUnread(item, userId), 0);
}

/**
 * One entry per conversation with unread messages, newest activity first.
 * Conversations without unread messages are dropped, so reading a chat removes
 * its entry as soon as its count reaches zero.
 */
export function chatNotificationsFor(
  conversations: ExpressConversation[] | null | undefined,
  userId?: string,
): ChatNotification[] {
  if (!userId) return [];

  return (conversations ?? [])
    .filter((conversation) => conversationUnread(conversation, userId) > 0)
    .map((conversation) => {
      const peer = otherParticipant(conversation, userId);
      return {
        id: `chat:${conversation.id}`,
        conversationId: conversation.id,
        name: peer?.name || "Conversation",
        avatar: peer?.avatar,
        lastMessage: conversation.lastMessage ?? "",
        count: conversationUnread(conversation, userId),
        lastMessageAt: conversation.lastMessageAt ?? "",
      };
    })
    .sort((a, b) => {
      const byTime = String(b.lastMessageAt).localeCompare(String(a.lastMessageAt));
      return byTime !== 0 ? byTime : a.conversationId.localeCompare(b.conversationId);
    });
}
