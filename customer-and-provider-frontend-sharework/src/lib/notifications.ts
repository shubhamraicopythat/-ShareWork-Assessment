import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/token";

export type NotificationsPayload = {
  notifications: Array<{
    id: string;
    type?: string;
    title: string;
    message: string;
    link?: string;
    isRead: boolean;
    createdAt?: string;
  }>;
  unreadCount: number;
};

const EMPTY: NotificationsPayload = { notifications: [], unreadCount: 0 };

let cache: NotificationsPayload | null = null;
let cacheUserId: string | null = null;
let inflight: Promise<NotificationsPayload> | null = null;

export function clearNotificationsCache() {
  cache = null;
  cacheUserId = null;
  inflight = null;
}

/** Shared notifications fetch — coalesces Strict Mode double-mount and remount races. */
export async function fetchNotifications(
  userId: string | undefined | null,
  force = false,
): Promise<NotificationsPayload> {
  if (!userId || !getAccessToken()) {
    clearNotificationsCache();
    return EMPTY;
  }

  if (!force && cache && cacheUserId === userId) {
    return cache;
  }

  if (!force && inflight && cacheUserId === userId) {
    return inflight;
  }

  cacheUserId = userId;
  inflight = api<NotificationsPayload>("/api/notifications?page=1")
    .then((res) => {
      const value: NotificationsPayload = {
        notifications: Array.isArray(res.notifications) ? res.notifications : [],
        unreadCount: Number(res.unreadCount ?? 0),
      };
      cache = value;
      return value;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export async function reloadNotifications(userId: string | undefined | null): Promise<NotificationsPayload> {
  return fetchNotifications(userId, true);
}

/**
 * Cut one notification for good. The server marks it dismissed for this user, so it
 * never comes back — not after a reload, and not after signing in again.
 */
export async function dismissNotification(
  userId: string | undefined | null,
  notificationId: string,
): Promise<NotificationsPayload> {
  await api(`/api/notifications/${notificationId}`, { method: "DELETE" });
  return reloadNotifications(userId);
}
