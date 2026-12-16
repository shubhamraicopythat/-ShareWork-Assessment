"use client";

import { useEffect, useState } from "react";
import {
  CHAT_NOTICE_EVENT,
  clearChatNotice,
  readChatNotice,
  type ChatNotice,
} from "@/lib/chat-target";

export function ChatRequestNotice() {
  const [notice, setNotice] = useState<ChatNotice | null>(null);

  useEffect(() => {
    const load = () => setNotice(readChatNotice());
    load();
    window.addEventListener(CHAT_NOTICE_EVENT, load);
    return () => window.removeEventListener(CHAT_NOTICE_EVENT, load);
  }, []);

  if (!notice) return null;

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-950 md:px-6">
      <div className="flex items-start justify-between gap-3">
        <p>
          {notice.requestId ? <span className="font-semibold">Request {notice.requestId}. </span> : null}
          {notice.message}
        </p>
        <button
          type="button"
          className="shrink-0 text-[12px] font-semibold underline"
          onClick={() => {
            clearChatNotice();
            setNotice(null);
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
