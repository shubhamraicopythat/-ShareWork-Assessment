const OBJECT_ID = /^[a-fA-F0-9]{24}$/;
const TARGET_KEY = "sw_conversation_target";

export type ConversationSession = "unknown" | "out" | "customer" | "provider" | "admin";

export type ConversationEntry =
  | { kind: "wait" }
  | { kind: "prompt-login"; conversationId: string }
  | { kind: "open"; conversationId: string }
  | { kind: "workspace" }
  | { kind: "ignore" };

export function conversationIdFromSearch(search: string): string {
  const value = new URLSearchParams(search.startsWith("?") ? search : `?${search}`).get("conversation") ?? "";
  return OBJECT_ID.test(value) ? value : "";
}

export function resolveConversationEntry(input: {
  search: string;
  storedId: string;
  session: ConversationSession;
}): ConversationEntry {
  const fromUrl = conversationIdFromSearch(input.search);
  const stored = OBJECT_ID.test(input.storedId) ? input.storedId : "";
  const conversationId = fromUrl || stored;

  if (input.session === "unknown") return { kind: "wait" };
  if (input.session === "admin") return { kind: "ignore" };
  if (!conversationId) {
    return input.session === "out" ? { kind: "ignore" } : { kind: "workspace" };
  }
  if (input.session === "out") return { kind: "prompt-login", conversationId };
  return { kind: "open", conversationId };
}

export function rememberConversationTarget(id: string) {
  if (typeof window === "undefined" || !OBJECT_ID.test(id)) return;
  window.sessionStorage.setItem(TARGET_KEY, id);
}

export function readConversationTarget(): string {
  if (typeof window === "undefined") return "";
  const value = window.sessionStorage.getItem(TARGET_KEY) ?? "";
  return OBJECT_ID.test(value) ? value : "";
}

export function clearConversationTarget() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(TARGET_KEY);
}
