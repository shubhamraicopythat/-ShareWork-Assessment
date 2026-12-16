const OBJECT_ID = /^[a-fA-F0-9]{24}$/;
const TARGET_KEY = "sw_chat_target";
const NOTICE_KEY = "sw_chat_notice";
const NOTICE_EVENT = "sw-chat-notice";

export type ChatTarget = {
  providerId: string;
  gigId?: string;
};

export type ChatNotice = {
  requestId: string;
  message: string;
};

export function resolveChatNavigation(result: {
  conversation?: { id?: unknown } | null;
} | null | undefined): { kind: "messages"; conversationId: string } | { kind: "unavailable" } {
  const conversationId = typeof result?.conversation?.id === "string" ? result.conversation.id : "";
  if (!OBJECT_ID.test(conversationId)) return { kind: "unavailable" };
  return { kind: "messages", conversationId };
}

export function parseChatTarget(value: unknown): ChatTarget | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { providerId?: unknown; gigId?: unknown };
  const providerId = typeof record.providerId === "string" ? record.providerId : "";
  if (!OBJECT_ID.test(providerId)) return null;
  if (record.gigId === undefined || record.gigId === "") {
    return { providerId };
  }
  const gigId = typeof record.gigId === "string" ? record.gigId : "";
  if (!OBJECT_ID.test(gigId)) return null;
  return { providerId, gigId };
}

export function rememberChatTarget(target: ChatTarget) {
  if (typeof window === "undefined") return;
  const parsed = parseChatTarget(target);
  if (!parsed) return;
  window.sessionStorage.setItem(TARGET_KEY, JSON.stringify(parsed));
}

export function readChatTarget(): ChatTarget | null {
  if (typeof window === "undefined") return null;
  try {
    return parseChatTarget(JSON.parse(window.sessionStorage.getItem(TARGET_KEY) || "null"));
  } catch {
    return null;
  }
}

export function clearChatTarget() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TARGET_KEY);
}

export function parseChatNotice(value: unknown): ChatNotice | null {
  if (!value || typeof value !== "object") return null;
  const record = value as { requestId?: unknown; message?: unknown };
  const message = typeof record.message === "string" ? record.message.trim() : "";
  if (!message || message.length > 500) return null;
  const requestId = typeof record.requestId === "string" && OBJECT_ID.test(record.requestId) ? record.requestId : "";
  return { requestId, message };
}

export function rememberChatNotice(notice: ChatNotice) {
  if (typeof window === "undefined") return;
  const parsed = parseChatNotice(notice);
  if (!parsed) return;
  window.sessionStorage.setItem(NOTICE_KEY, JSON.stringify(parsed));
  window.dispatchEvent(new Event(NOTICE_EVENT));
}

export function readChatNotice(): ChatNotice | null {
  if (typeof window === "undefined") return null;
  try {
    return parseChatNotice(JSON.parse(window.sessionStorage.getItem(NOTICE_KEY) || "null"));
  } catch {
    return null;
  }
}

export function clearChatNotice() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(NOTICE_KEY);
  window.dispatchEvent(new Event(NOTICE_EVENT));
}

export const CHAT_NOTICE_EVENT = NOTICE_EVENT;
