"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { X } from "@/components/icons/HtmlIcons";
import { api } from "@/lib/api";
import { getAccessToken } from "@/lib/token";

const TONES = {
  amber: "border-amber-200 bg-amber-50",
  green: "border-green-200 bg-green-50",
  blue: "border-blue-200 bg-blue-50",
} as const;

/**
 * Status notices the user cut are stored on their account, so a dismissed notice
 * never shows again — not after a reload, and not after signing out and back in.
 * The cache is keyed by access token so a different account always re-reads it.
 */
let dismissedCache: { token: string; promise: Promise<Set<string>> } | null = null;

function loadDismissedNotices(): Promise<Set<string>> {
  const token = getAccessToken();
  if (!token) return Promise.resolve(new Set<string>());
  if (dismissedCache?.token === token) return dismissedCache.promise;

  const promise = api<{ notices?: string[] }>("/api/users/me/notices")
    .then((res) => new Set(Array.isArray(res.notices) ? res.notices : []))
    .catch(() => new Set<string>());

  dismissedCache = { token, promise };
  return promise;
}

/**
 * Hides a notice for good: the key is added to the account's dismissed list so it
 * stays gone everywhere, and the local cache is updated for the next mount.
 */
export async function cutNotice(noticeKey: string): Promise<void> {
  const token = getAccessToken();
  if (!token) return;

  const current = dismissedCache?.token === token ? dismissedCache : null;
  const promise = (current ? current.promise : loadDismissedNotices()).then(async (set) => {
    set.add(noticeKey);
    await api("/api/users/me/notices", {
      method: "POST",
      body: JSON.stringify({ key: noticeKey }),
    }).catch(() => undefined);
    return set;
  });
  dismissedCache = { token, promise };
  await promise;
}

/**
 * A status confirmation, not a permanent part of the page. It fades away on its
 * own, and once the user cuts it the dismissal is saved on their account so it is
 * never shown again — even after signing in again on any device.
 */
export function AutoDismissNotice({
  noticeKey,
  children,
  tone = "amber",
  autoHideMs = 8000,
}: {
  noticeKey: string;
  children: ReactNode;
  tone?: keyof typeof TONES;
  autoHideMs?: number;
}) {
  // "loading" keeps the notice out of the first paint: a cut notice must not flash.
  const [state, setState] = useState<"loading" | "visible" | "hidden" | "cut">("loading");

  useEffect(() => {
    let active = true;
    void loadDismissedNotices().then((dismissed) => {
      if (!active) return;
      setState(dismissed.has(noticeKey) ? "cut" : "visible");
    });
    return () => {
      active = false;
    };
  }, [noticeKey]);

  const hide = useCallback(() => setState("hidden"), []);
  const cut = useCallback(() => {
    setState("cut");
    void cutNotice(noticeKey);
  }, [noticeKey]);

  useEffect(() => {
    if (state !== "visible") return undefined;
    const timer = window.setTimeout(hide, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [state, autoHideMs, hide]);

  if (state !== "visible") return null;

  return (
    <div className={`relative mb-4 rounded-[4px] border p-4 pr-9 text-[13px] ${TONES[tone]}`}>
      {children}
      <button
        type="button"
        onClick={cut}
        aria-label="Remove this notice"
        title="Remove — won't show again"
        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full text-zinc-500 transition-colors hover:bg-black/5 hover:text-zinc-800"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
