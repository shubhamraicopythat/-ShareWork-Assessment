"use client";

import { useEffect, useSyncExternalStore } from "react";
import { api } from "@/lib/api";

/** Admin is REST-only, so the unread message badge refreshes on this interval. */
export const UNREAD_MESSAGES_POLL_MS = 10000;

let cache = 0;
let inflight = null;
const listeners = new Set();
let pollTimer = null;
let pollRefs = 0;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return cache;
}

export async function refreshUnreadMessages(force = false) {
  if (!force && inflight) return inflight;

  inflight = api("/api/admin/conversations/unread-count")
    .then((res) => {
      const next = Number(res.unreadCount ?? 0);
      if (next !== cache) {
        cache = next;
        emit();
      }
      return next;
    })
    .catch(() => cache)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

/** Ref-counted poller so Header and Sidebar share one interval and one request. */
function startPolling() {
  pollRefs += 1;
  if (pollRefs === 1) {
    void refreshUnreadMessages(true);
    pollTimer = setInterval(() => {
      void refreshUnreadMessages(true);
    }, UNREAD_MESSAGES_POLL_MS);
  }

  return () => {
    pollRefs -= 1;
    if (pollRefs > 0) return;
    pollRefs = 0;
    clearInterval(pollTimer);
    pollTimer = null;
  };
}

export function useUnreadMessages() {
  const unreadMessages = useSyncExternalStore(subscribe, getSnapshot, () => 0);
  useEffect(() => startPolling(), []);
  return unreadMessages;
}
