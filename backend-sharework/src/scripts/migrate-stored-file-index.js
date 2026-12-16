import mongoose from 'mongoose';
import { env } from '../config/env.js';
import StoredFile from '../models/StoredFile.js';

/**
 * Older deployments created `storageKey_1` as unique but not sparse. GridFS
 * uploads omit storageKey, and a non-sparse index stores every omission as
 * null, so the second uploaded file failed with E11000 on storageKey: null.
 * The schema declares the index sparse; this rebuilds the stale one to match.
 */
async function migrateStoredFileIndex() {
  console.log('Connecting to database...');
  await mongoose.connect(env.MONGODB_URI);

  const collection = StoredFile.collection;
  const indexes = await collection.indexes();
  const existing = indexes.find((index) => index.name === 'storageKey_1');

  if (existing && existing.unique && !existing.sparse) {
    console.log('Dropping non-sparse unique storageKey_1 index...');
    await collection.dropIndex('storageKey_1');
  }

  console.log('Ensuring the sparse unique storageKey index exists...');
  await collection.createIndex(
    { storageKey: 1 },
    { name: 'storageKey_1', unique: true, sparse: true, background: true },
  );

  const after = (await collection.indexes()).find((index) => index.name === 'storageKey_1');
  console.log('storageKey_1 now:', JSON.stringify({ unique: after?.unique, sparse: after?.sparse }));

  await mongoose.disconnect();
  console.log('Migration completed successfully.');
}

migrateStoredFileIndex().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
