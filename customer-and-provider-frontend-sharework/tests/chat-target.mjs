import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");
const source = read("src/lib/chat-target.ts");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { parseChatTarget, parseChatNotice, resolveChatNavigation } = await import(
  `data:text/javascript,${encodeURIComponent(compiled)}`
);

const providerId = "507f1f77bcf86cd799439011";
const gigId = "507f1f77bcf86cd799439012";
let failed = 0;

const check = (name, fn) => {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || "failed");
  }
};

check("logged-out chat target keeps a valid provider and gig", () => {
  const stored = parseChatTarget({ providerId, gigId });
  assert.deepEqual(stored, { providerId, gigId });
  assert.equal(parseChatTarget({ providerId }).providerId, providerId);
  assert.equal(parseChatTarget({ providerId: "nope" }), null);
  assert.equal(parseChatTarget({ providerId, gigId: "bad" }), null);
  assert.equal(parseChatTarget({ providerId, token: "secret" }).providerId, providerId);
  assert.equal("token" in parseChatTarget({ providerId, token: "secret" }), false);
});

check("pending notice keeps the request id and drops unsafe text", () => {
  const notice = parseChatNotice({
    requestId: providerId,
    message: "Your request has been received. The Provider is currently unavailable.",
  });
  assert.equal(notice.requestId, providerId);
  assert.equal(parseChatNotice({ requestId: "bad", message: "Pending." }).requestId, "");
  assert.equal(parseChatNotice({ requestId: providerId, message: "" }), null);
});

check("chat opens for any availability when the conversation id is valid", () => {
  const conversationId = "507f1f77bcf86cd799439013";
  for (const chatReady of [true, false]) {
    assert.deepEqual(
      resolveChatNavigation({
        conversation: { id: conversationId },
        connectionRequest: { chatReady, status: chatReady ? "connecting" : "pending" },
      }),
      { kind: "messages", conversationId },
    );
  }
  assert.deepEqual(resolveChatNavigation({ conversation: { id: "" }, connectionRequest: { chatReady: false } }), {
    kind: "unavailable",
  });
  assert.deepEqual(resolveChatNavigation({ conversation: { id: "not-an-id" } }), { kind: "unavailable" });
  assert.deepEqual(resolveChatNavigation(null), { kind: "unavailable" });
});

check("chat click stores the provider before login and resumes after auth", () => {
  const browse = read("src/components/app/BrowsePage.tsx");
  const chatStart = browse.indexOf("const chat = async");
  const chatEnd = browse.indexOf("return (", chatStart);
  const chat = browse.slice(chatStart, chatEnd);
  assert.equal(chat.includes("rememberChatTarget"), true);
  assert.equal(chat.indexOf("rememberChatTarget") < chat.indexOf('spa.goAuth("login")'), true);
  assert.equal(chat.includes('outcome.kind === "messages"'), true);
  assert.equal(chat.includes('spa.setView("messages"'), true);
  const profile = read("src/components/app/ProviderProfilePage.tsx");
  assert.equal(profile.includes("publishChatResult"), true);
  assert.equal(profile.includes('spa.setView("messages"'), true);
  const auth = read("src/components/auth/AuthForm.tsx");
  assert.equal(auth.includes("readChatTarget()"), true);
  assert.equal(auth.includes("resumeChatTarget(chatTarget)"), true);
  assert.equal(auth.indexOf("readConversationTarget()") < auth.indexOf("readChatTarget()"), true);
  assert.equal(auth.includes('outcome.kind === "messages"'), true);
  const client = read("src/lib/chat.ts");
  const publishStart = client.indexOf("export function publishChatResult");
  const publishEnd = client.indexOf("export async function resumeChatTarget");
  const publish = client.slice(publishStart, publishEnd);
  assert.equal(client.includes('"/api/connection-requests"'), true);
  assert.equal(publish.includes("resolveChatNavigation"), true);
  assert.equal(publish.includes("clearChatNotice"), true);
  assert.equal(publish.includes("chatReady"), false);
  assert.equal(publish.includes("rememberChatNotice"), false);
  const gate = read("src/components/app/ShareWorkSpa.tsx");
  assert.equal(gate.includes('socket?.on("connect", onConnect)'), true);
  assert.equal(gate.includes('update_online_status'), true);
});

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log("chat target tests passed");
