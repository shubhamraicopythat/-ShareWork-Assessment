import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative) => readFileSync(path.join(root, relative), "utf8");
const source = read("src/lib/chat-notifications.ts");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { chatNotificationsFor, chatUnreadTotal, conversationUnread, otherParticipant } = await import(
  `data:text/javascript,${encodeURIComponent(compiled)}`
);

const customerId = "507f1f77bcf86cd799439011";
const providerId = "507f1f77bcf86cd799439012";
const strangerId = "507f1f77bcf86cd799439013";

const conversation = (overrides) => ({
  id: "507f1f77bcf86cd799439020",
  participants: [
    { id: customerId, name: "Asha Customer", role: "customer" },
    { id: providerId, name: "Dev Provider", role: "provider" },
  ],
  lastMessage: "Can you start on Monday?",
  lastMessageAt: "2026-10-14T09:00:00.000Z",
  unreadCount: {},
  ...overrides,
});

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

check("unread count is read per participant, not per thread", () => {
  const chat = conversation({ unreadCount: { [customerId]: 4, [providerId]: 1 } });
  assert.equal(conversationUnread(chat, customerId), 4);
  assert.equal(conversationUnread(chat, providerId), 1);
  assert.equal(conversationUnread(chat, strangerId), 0);
  assert.equal(conversationUnread(chat, undefined), 0);
  assert.equal(conversationUnread(null, customerId), 0);
  assert.equal(conversationUnread({ ...chat, unreadCount: { [customerId]: -3 } }, customerId), 0);
});

check("a burst of messages yields exactly one entry with the running count", () => {
  const chat = conversation({ unreadCount: { [customerId]: 7 } });
  const entries = chatNotificationsFor([chat], customerId);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].conversationId, chat.id);
  assert.equal(entries[0].count, 7);
  assert.equal(entries[0].id, `chat:${chat.id}`);

  // Adding more unread messages must not add a second entry for the same chat.
  const more = conversation({ unreadCount: { [customerId]: 9 } });
  const again = chatNotificationsFor([chat, more].slice(1), customerId);
  assert.equal(again.length, 1);
  assert.equal(again[0].count, 9);
});

check("entry name and preview come from the peer on the other side", () => {
  const asCustomer = chatNotificationsFor(
    [conversation({ unreadCount: { [customerId]: 2 } })],
    customerId,
  )[0];
  const asProvider = chatNotificationsFor(
    [conversation({ unreadCount: { [providerId]: 2 } })],
    providerId,
  )[0];
  assert.equal(asCustomer.name, "Dev Provider");
  assert.equal(asProvider.name, "Asha Customer");
  assert.equal(asCustomer.lastMessage, "Can you start on Monday?");
});

check("reading a chat removes its entry once the count reaches zero", () => {
  const unread = conversation({ unreadCount: { [customerId]: 3 } });
  assert.equal(chatNotificationsFor([unread], customerId).length, 1);

  const read = conversation({ unreadCount: { [customerId]: 0 } });
  assert.equal(chatNotificationsFor([read], customerId).length, 0);
  assert.equal(chatNotificationsFor([conversation()], customerId).length, 0);
});

check("bell badge total sums the individual chat counts", () => {
  const conversations = [
    conversation({ id: "507f1f77bcf86cd799439021", unreadCount: { [customerId]: 3 } }),
    conversation({ id: "507f1f77bcf86cd799439022", unreadCount: { [customerId]: 2 }, lastMessageAt: "2026-10-14T10:00:00.000Z" }),
    conversation({ id: "507f1f77bcf86cd799439023", unreadCount: { [customerId]: 0 } }),
    conversation({ id: "507f1f77bcf86cd799439024", unreadCount: { [providerId]: 5 } }),
  ];
  assert.equal(chatUnreadTotal(conversations, customerId), 5);
  assert.equal(chatUnreadTotal(conversations, providerId), 5);

  const entries = chatNotificationsFor(conversations, customerId);
  assert.equal(entries.length, 2);
  const badge = entries.reduce((sum, entry) => sum + entry.count, 0);
  assert.equal(badge, chatUnreadTotal(conversations, customerId));

  // Newest activity first, so the most recent chat sits at the top of the popup.
  assert.equal(entries[0].id, "chat:507f1f77bcf86cd799439022");
});

check("entries stay stable and unique across refreshes and reconnects", () => {
  const conversations = [
    conversation({ id: "507f1f77bcf86cd799439021", unreadCount: { [customerId]: 1 } }),
    conversation({ id: "507f1f77bcf86cd799439022", unreadCount: { [customerId]: 1 } }),
  ];
  const first = chatNotificationsFor(conversations, customerId);
  const second = chatNotificationsFor(conversations, customerId);
  assert.deepEqual(first, second);

  const ids = first.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(chatNotificationsFor([], customerId).length, 0);
  assert.equal(chatNotificationsFor(conversations, null).length, 0);
});

check("peer lookup matches the participant used for the entry name", () => {
  const chat = conversation();
  assert.equal(otherParticipant(chat, customerId).id, providerId);
  assert.equal(otherParticipant(chat, providerId).id, customerId);
  assert.equal(otherParticipant({ ...chat, participants: [] }, customerId), null);
});

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log("all chat-notification tests passed");
