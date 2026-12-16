import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const source = read('src/lib/conversation-link.ts');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { conversationIdFromSearch, resolveConversationEntry } = await import(
  `data:text/javascript,${encodeURIComponent(compiled)}`
);

const id = '507f1f77bcf86cd799439011';
let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    console.log(`ok ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`fail ${name}`);
    console.error(error?.stack || error?.message || 'failed');
  }
};

check('parser keeps a valid conversation id and drops secrets', () => {
  assert.equal(conversationIdFromSearch(`?conversation=${id}`), id);
  assert.equal(conversationIdFromSearch(`conversation=${id}`), id);
  assert.equal(conversationIdFromSearch('?conversation=not-valid'), '');
  assert.equal(conversationIdFromSearch('?token=secret'), '');
  assert.equal(conversationIdFromSearch(`?conversation=${id}&token=secret`), id);
});

check('logged-out visitor keeps the email target for sign-in', () => {
  const captured = conversationIdFromSearch(`?conversation=${id}`);
  const afterPin = resolveConversationEntry({ search: '', storedId: captured, session: 'out' });
  assert.equal(afterPin.kind, 'prompt-login');
  assert.equal(afterPin.conversationId, id);
  const afterSignIn = resolveConversationEntry({
    search: '',
    storedId: afterPin.conversationId,
    session: 'customer',
  });
  assert.equal(afterSignIn.kind, 'open');
  assert.equal(afterSignIn.conversationId, id);
});

check('logged-in visitor opens the conversation instead of the workspace home', () => {
  const fromUrl = resolveConversationEntry({
    search: `?conversation=${id}`,
    storedId: '',
    session: 'provider',
  });
  assert.equal(fromUrl.kind, 'open');
  assert.equal(fromUrl.conversationId, id);
  const fromStore = resolveConversationEntry({ search: '', storedId: id, session: 'customer' });
  assert.equal(fromStore.kind, 'open');
  assert.equal(fromStore.conversationId, id);
});

check('invalid and empty links do not open a conversation', () => {
  assert.equal(
    resolveConversationEntry({ search: '?conversation=not-valid', storedId: '', session: 'customer' }).kind,
    'workspace',
  );
  assert.equal(
    resolveConversationEntry({ search: '', storedId: '', session: 'out' }).kind,
    'ignore',
  );
  assert.equal(
    resolveConversationEntry({ search: `?conversation=${id}`, storedId: id, session: 'admin' }).kind,
    'ignore',
  );
  assert.equal(
    resolveConversationEntry({ search: `?conversation=${id}`, storedId: '', session: 'unknown' }).kind,
    'wait',
  );
});

check('homepage pin stores the conversation id before clearing the url', () => {
  const spa = read('src/components/app/SpaNav.tsx');
  const pinStart = spa.indexOf('function pinHomeUrl');
  const pinEnd = spa.indexOf('export type SpaScreen');
  const pin = spa.slice(pinStart, pinEnd);
  assert.equal(pin.includes('rememberConversationTarget'), true);
  assert.equal(pin.indexOf('rememberConversationTarget') < pin.indexOf('replaceState'), true);
  const app = read('src/components/app/ShareWorkSpa.tsx');
  assert.equal(app.includes('resolveConversationEntry'), true);
  assert.equal(app.includes('prompt-login'), true);
  assert.equal(app.includes('inboxName: entry.conversationId'), true);
  const auth = read('src/components/auth/AuthForm.tsx');
  assert.equal(auth.includes('readConversationTarget()'), true);
  assert.equal(auth.includes('inboxName: target'), true);
  const detail = read('src/components/app/ConversationDetailPage.tsx');
  const unavailable = detail.indexOf('This conversation is unavailable.');
  const messageList = detail.indexOf('messages.map');
  assert.equal(unavailable > 0, true);
  assert.equal(unavailable < messageList, true);
});

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}

console.log('conversation deep link tests passed');
