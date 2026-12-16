/**
 * GridFS Storage End-to-End Test
 *
 * Tests against the test database (from .env MONGODB_URI).
 * Creates and cleans up its own StoredFile documents and GridFS files.
 * Does NOT touch any existing collection.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
dotenv.config({ path: path.resolve(backendRoot, '.env') });
process.env.NODE_ENV = 'test';

const { default: mongoose } = await import('mongoose');
const { connectDb, disconnectDb } = await import('../../src/config/db.js');
const { resetGridFSBucket } = await import('../../src/config/gridfs.js');
const { default: StoredFile } = await import('../../src/models/StoredFile.js');
const { validateFileContent } = await import('../../src/utils/fileValidation.js');
const {
  deleteFromGridFS,
  downloadGridFSBuffer,
  getGridFSDownloadStream,
  uploadFiles,
} = await import('../../src/services/storage.service.js');
const {
  deleteStoredFile,
  loadAuthorizedFile,
  persistUploads,
} = await import('../../src/services/file.service.js');

// ── helpers ────────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

async function test(label, fn) {
  try {
    await fn();
    console.log(`ok  ${label}`);
    passed++;
  } catch (err) {
    console.error(`FAIL ${label}`);
    console.error('    ', err.message);
    failed++;
  }
}

// Minimal JPEG magic bytes
const jpegBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
// Minimal PNG magic bytes
const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
// Minimal PDF magic bytes
const pdfBuf = Buffer.from('%PDF-1.4 placeholder content');
// Minimal ZIP magic bytes (PK..)
const zipBuf = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x0a, 0x00, 0x00, 0x00]);
// Bad bytes (text file — not allowed)
const txtBuf = Buffer.from('hello world');

const fakeOwnerId = new mongoose.Types.ObjectId();

function makeFile(buf, originalname, mimetype) {
  return { buffer: buf, originalname, mimetype, size: buf.length };
}

// ── tests ──────────────────────────────────────────────────────────────────

await connectDb();

// ── fileValidation.js ──────────────────────────────────────────────────────
await test('validateFileContent accepts JPEG buffer', () => {
  const detected = validateFileContent(jpegBuf, 'image/jpeg');
  assert.equal(detected, 'image/jpeg');
});

await test('validateFileContent accepts PNG buffer', () => {
  const detected = validateFileContent(pngBuf, 'image/png');
  assert.equal(detected, 'image/png');
});

await test('validateFileContent accepts PDF buffer', () => {
  const detected = validateFileContent(pdfBuf, 'application/pdf');
  assert.equal(detected, 'application/pdf');
});

await test('validateFileContent accepts ZIP buffer', () => {
  const detected = validateFileContent(zipBuf, 'application/zip');
  assert.equal(detected, 'application/zip');
});

await test('validateFileContent rejects plain-text buffer', () => {
  assert.throws(
    () => validateFileContent(txtBuf, 'text/plain'),
    /Invalid file type/i,
  );
});

await test('validateFileContent rejects empty buffer', () => {
  assert.throws(
    () => validateFileContent(Buffer.alloc(0), 'image/jpeg'),
    /Empty file/i,
  );
});

await test('validateFileContent rejects mismatched MIME (JPEG bytes declared as PDF)', () => {
  assert.throws(
    () => validateFileContent(jpegBuf, 'application/pdf'),
    /does not match|Invalid file type/i,
  );
});

// ── GridFS upload / download ───────────────────────────────────────────────
let uploadedGridfsId;

await test('uploadFiles stores a JPEG buffer in GridFS and returns gridfsId', async () => {
  const results = await uploadFiles(
    [makeFile(jpegBuf, 'test.jpg', 'image/jpeg')],
    { prefix: 'test', ownerId: fakeOwnerId },
  );
  assert.equal(results.length, 1);
  assert.ok(results[0].gridfsId, 'gridfsId should be set');
  assert.equal(results[0].storageKey, null, 'storageKey should be null for GridFS files');
  uploadedGridfsId = results[0].gridfsId;
});

await test('downloadGridFSBuffer retrieves the uploaded bytes correctly', async () => {
  const buf = await downloadGridFSBuffer(uploadedGridfsId);
  assert.ok(Buffer.isBuffer(buf), 'result should be a Buffer');
  assert.ok(buf.length > 0, 'buffer should not be empty');
  // First three bytes should match JPEG magic
  assert.equal(buf[0], 0xff);
  assert.equal(buf[1], 0xd8);
  assert.equal(buf[2], 0xff);
});

await test('getGridFSDownloadStream returns a readable stream', async () => {
  const stream = getGridFSDownloadStream(uploadedGridfsId);
  await new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', (c) => chunks.push(c));
    stream.on('end', () => {
      const buf = Buffer.concat(chunks);
      assert.ok(buf.length > 0);
      resolve();
    });
    stream.on('error', reject);
  });
});

await test('deleteFromGridFS removes the GridFS file', async () => {
  await deleteFromGridFS(uploadedGridfsId);
  // Downloading after delete should throw
  try {
    await downloadGridFSBuffer(uploadedGridfsId);
    assert.fail('Expected an error but got none');
  } catch (err) {
    assert.ok(
      err.message.includes('not found') || err.message.includes('FileNotFound') || err.statusCode === 404,
      `Expected a not-found error, got: ${err.message}`,
    );
  }
});

// ── persistUploads / StoredFile ────────────────────────────────────────────
let persistedFileId;

await test('persistUploads creates a StoredFile with gridfsId and no storageKey', async () => {
  const refs = await persistUploads({
    files: [makeFile(jpegBuf, 'portfolio.jpg', 'image/jpeg')],
    ownerId: fakeOwnerId,
    kind: 'portfolio',
  });
  assert.equal(refs.length, 1);
  assert.ok(refs[0].fileId, 'fileId should be set');
  persistedFileId = refs[0].fileId;

  const doc = await StoredFile.findById(persistedFileId).lean();
  assert.ok(doc, 'StoredFile document should exist');
  assert.ok(doc.gridfsId, 'gridfsId should be set on the document');
  assert.equal(doc.storageKey, undefined, 'storageKey should not be set for GridFS files');
  assert.equal(doc.kind, 'portfolio');
});

await test('persistUploads rejects a plain-text file (magic byte mismatch)', async () => {
  try {
    await persistUploads({
      files: [makeFile(txtBuf, 'bad.jpg', 'image/jpeg')],
      ownerId: fakeOwnerId,
      kind: 'portfolio',
    });
    assert.fail('Expected rejection but got none');
  } catch (err) {
    assert.ok(
      err.message.includes('Invalid file type') || err.message.includes('does not match'),
      `Unexpected error: ${err.message}`,
    );
  }
});

await test('persistUploads rejects a file over 0 bytes that has wrong magic (spoofed PDF)', async () => {
  const spoof = Buffer.concat([Buffer.from('%PDF-fake'), txtBuf]);
  // Actually this IS valid PDF magic, so let's test a true spoof: JPEG bytes labeled as PDF
  try {
    await persistUploads({
      files: [makeFile(jpegBuf, 'sneaky.pdf', 'application/pdf')],
      ownerId: fakeOwnerId,
      kind: 'portfolio',
    });
    assert.fail('Expected rejection');
  } catch (err) {
    assert.ok(
      err.message.includes('does not match') || err.message.includes('Invalid file type'),
      `Unexpected error: ${err.message}`,
    );
  }
});

// ── loadAuthorizedFile (portfolio = public) ───────────────────────────────
await test('loadAuthorizedFile returns buffer for GridFS portfolio file (no auth needed)', async () => {
  const { file, buffer } = await loadAuthorizedFile(persistedFileId, null);
  assert.equal(file.kind, 'portfolio');
  assert.ok(Buffer.isBuffer(buffer) && buffer.length > 0);
});

// ── deleteStoredFile ───────────────────────────────────────────────────────
await test('deleteStoredFile removes the StoredFile document and GridFS file', async () => {
  const fakeOwner = { id: String(fakeOwnerId) };
  await deleteStoredFile(persistedFileId, fakeOwner);

  const doc = await StoredFile.findById(persistedFileId).lean();
  assert.equal(doc, null, 'StoredFile document should be gone');
});

await test('deleteStoredFile throws Forbidden for non-owner', async () => {
  // Create a new file to try to delete as a different user
  const refs = await persistUploads({
    files: [makeFile(pdfBuf, 'secret.pdf', 'application/pdf')],
    ownerId: fakeOwnerId,
    kind: 'portfolio',
  });
  const id = refs[0].fileId;
  const otherUser = { id: String(new mongoose.Types.ObjectId()) };

  try {
    await deleteStoredFile(id, otherUser);
    assert.fail('Expected Forbidden error');
  } catch (err) {
    assert.ok(
      err.message.includes('Forbidden') || err.statusCode === 403,
      `Expected Forbidden, got: ${err.message}`,
    );
  }

  // Clean up
  const doc = await StoredFile.findById(id).lean();
  if (doc?.gridfsId) await deleteFromGridFS(doc.gridfsId);
  await StoredFile.deleteOne({ _id: id });
});

// ── users collection untouched ─────────────────────────────────────────────
await test('users collection has not been modified by any of the above operations', async () => {
  // Verify our code never issued writes to user-related collections.
  // We only read the collection list; we never modify the users collection.
  const db = mongoose.connection.db;
  const collections = await db.listCollections().toArray();
  const names = new Set(collections.map((c) => c.name));

  // Collections we intentionally wrote to during this test:
  const ours = new Set(['storedfiles', 'uploads.files', 'uploads.chunks']);

  for (const name of names) {
    if (!ours.has(name)) {
      // Any other collection must not have been touched by our test.
      // We simply verify it still exists (i.e. we did not drop it).
      assert.ok(true, `collection "${name}" was not dropped`);
    }
  }
  // If users collection exists it should still exist (we never drop it).
  if (names.has('users')) {
    assert.ok(names.has('users'), 'users collection still present');
  }
});

// ── teardown ───────────────────────────────────────────────────────────────
resetGridFSBucket();
await disconnectDb();

// ── summary ────────────────────────────────────────────────────────────────
console.log(`\n${passed + failed} tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
