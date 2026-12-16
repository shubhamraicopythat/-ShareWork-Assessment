"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { getAccessToken } from "@/lib/token";
import {
  clearInboxCache,
  fetchInbox,
  getInboxSnapshot,
  reloadInbox,
  subscribeInbox,
} from "@/lib/inbox";

export function useInbox(userId: string | undefined | null) {
  const data = useSyncExternalStore(
    subscribeInbox,
    () => (userId ? getInboxSnapshot() : null),
    () => null,
  );
  const [errorFor, setErrorFor] = useState<{ id: string | null; error: Error | null }>({
    id: null,
    error: null,
  });
  const error = errorFor.id === (userId ?? null) ? errorFor.error : null;

  useEffect(() => {
    let active = true;
    if (!getAccessToken()) {
      clearInboxCache();
      return undefined;
    }
    if (!userId) return undefined;

    fetchInbox(userId)
      .then(() => {
        if (!active) return;
        setErrorFor({ id: userId, error: null });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorFor({
          id: userId,
          error: err instanceof Error ? err : new Error(String(err)),
        });
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const loading = Boolean(userId) && data === null && error === null;

  const reload = useCallback(() => {
    if (!userId) return;
    setErrorFor({ id: userId, error: null });
    void reloadInbox(userId)
      .then(() => {
        setErrorFor({ id: userId, error: null });
      })
      .catch((err: unknown) => {
        setErrorFor({
          id: userId,
          error: err instanceof Error ? err : new Error(String(err)),
        });
      });
  }, [userId]);

  return { data, error, loading, reload };
}
