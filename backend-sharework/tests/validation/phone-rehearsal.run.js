import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { describeMongoTarget } from '../../src/migrations/mongoTarget.js';
import { buildPhoneReview, inspectStoredPhone } from '../../src/validations/phoneReview.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = await MongoMemoryServer.create();
const client = new MongoClient(server.getUri());

const runScript = (script, uri, args = [], envOverrides = {}) => new Promise((resolve) => {
  const env = { ...process.env, NODE_ENV: 'development', ...envOverrides };
  if (uri == null) delete env.MONGODB_URI;
  else env.MONGODB_URI = uri;
  const child = spawn(process.execPath, [script, ...args], {
    cwd: backendRoot,
    env,
    windowsHide: true,
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => {
    stdout += chunk;
  });
  child.stderr.on('data', (chunk) => {
    stderr += chunk;
  });
  child.on('close', (code) => resolve({ code, stdout, stderr }));
});

const assertPrivate = (text) => {
  assert.equal(text.includes('9876543210'), false);
  assert.equal(text.includes('+919876543210'), false);
  assert.equal(text.includes('mongodb+srv'), false);
  assert.equal(text.includes('@'), false);
};

const legacyIndexes = async (collection) => {
  await collection.createIndex({ phone: 1 }, { unique: true, name: 'phone_1' });
  await collection.createIndex(
    { phone: 1 },
    { unique: true, name: 'phone_unique_present', partialFilterExpression: { phone: { $type: 'string' } } },
  );
};

const indexNames = async (collection) => (await collection.indexes()).map((index) => index.name);

try {
  const short = inspectStoredPhone('12');
  assert.equal(short.assessment, 'invalid');
  assert.equal(short.reason, 'fewer-than-8-digits');
  assert.equal(short.parsed, false);

  const national = inspectStoredPhone('9876543210');
  const international = inspectStoredPhone('+919876543210');
  const prefixed = inspectStoredPhone('919876543210');
  assert.equal(national.parsed, true);
  assert.equal(international.parsed, true);
  assert.equal(prefixed.parsed, true);
  assert.equal(national.canonical, international.canonical);
  assert.equal(prefixed.canonical, international.canonical);
  assert.match(national.reason, /default-country-IN/);
  assert.match(international.reason, /explicit-international/);

  const review = buildPhoneReview([
    { _id: 'a', role: 'customer', createdAt: new Date('2024-01-02T00:00:00Z'), phone: '9876543210', isVerified: true, moderationStatus: 'active' },
    { _id: 'b', role: 'provider', createdAt: new Date('2024-03-04T00:00:00Z'), phone: '+919876543210', isVerified: false, moderationStatus: 'active' },
    { _id: 'c', role: 'customer', createdAt: new Date('2024-05-06T00:00:00Z'), phone: '12', isVerified: false, moderationStatus: 'active' },
  ]);
  assert.equal(review.collisions.length, 1);
  assert.equal(review.collisions[0].samePerson, false);
  assert.deepEqual(review.attention.map((row) => row.role).slice(0, 2).sort(), ['customer', 'provider']);
  assert.equal(review.unparseable.length, 1);
  assert.equal(review.unparseable[0].assessment, 'invalid');
  assert.equal(review.unparseable[0].reason, 'fewer-than-8-digits');
  assert.equal(JSON.stringify(review.attention).includes('9876543210'), false);
  assert.equal(JSON.stringify(review.attention).includes('+919876543210'), false);
  assert.equal(review.restricted[0].documentId, 'a');

  const missingUri = await runScript('src/scripts/migrate-phone-index.js', null);
  assert.equal(missingUri.code, 1);
  assert.match(missingUri.stderr, /Set MONGODB_URI/);
  assert.equal(missingUri.stderr.includes('mongodb'), false);
  assert.equal(missingUri.stdout.includes('Dry run'), false);

  const atlasRefused = await runScript(
    'src/scripts/report-phone-review.js',
    'mongodb+srv://example:example@cluster.mongodb.net/sharework',
  );
  assert.equal(atlasRefused.code, 1);
  assert.match(atlasRefused.stderr, /Atlas/);
  assert.equal(atlasRefused.stderr.includes('example'), false);
  assert.equal(atlasRefused.stderr.includes('mongodb'), false);

  const productionRefused = await runScript(
    'src/scripts/report-phone-shapes.js',
    'mongodb://127.0.0.1:27017/sharework',
    [],
    { NODE_ENV: 'production' },
  );
  assert.equal(productionRefused.code, 1);
  assert.match(productionRefused.stderr, /NODE_ENV=production/);
  assert.equal(productionRefused.stdout.includes('shapes'), false);

  await client.connect();
  const blockedUri = `${server.getUri()}blocked`;
  const resolvedUri = `${server.getUri()}resolved`;
  assert.equal(describeMongoTarget(blockedUri, 'development').targetClass, 'local');
  assert.notEqual(describeMongoTarget(blockedUri, 'development').targetClass, 'atlas');

  const blocked = client.db('blocked').collection('users');
  await legacyIndexes(blocked);
  await blocked.insertMany([
    { role: 'customer', phone: '+919876543210', createdAt: new Date('2024-01-02T00:00:00Z'), isVerified: true, moderationStatus: 'active' },
    { role: 'provider', phone: '9876543210', createdAt: new Date('2024-03-04T00:00:00Z'), isVerified: false, moderationStatus: 'active' },
    { role: 'customer', phone: '12', createdAt: new Date('2024-05-06T00:00:00Z'), isVerified: false, moderationStatus: 'active' },
    { role: 'customer', phone: '+14155552671', createdAt: new Date('2024-06-07T00:00:00Z'), isVerified: true, moderationStatus: 'active' },
  ]);

  const blockedReview = await runScript('src/scripts/report-phone-review.js', blockedUri);
  assert.equal(blockedReview.code, 0, blockedReview.stderr);
  assertPrivate(blockedReview.stdout + blockedReview.stderr);
  assert.match(blockedReview.stdout, /"samePerson": false/);
  assert.match(blockedReview.stdout, /customer/);
  assert.match(blockedReview.stdout, /provider/);
  assert.match(blockedReview.stdout, /"assessment": "invalid"/);
  assert.equal(blockedReview.stdout.includes('documentId'), false);

  const blockedReport = await runScript('src/scripts/report-phone-shapes.js', blockedUri);
  assert.equal(blockedReport.code, 0);
  assertPrivate(blockedReport.stdout + blockedReport.stderr);
  assert.match(blockedReport.stdout, /"targetClass": "local"/);
  assert.match(blockedReport.stdout, /"databaseName": "blocked"/);
  assert.match(blockedReport.stdout, /"normalizedCollisionGroups": 1/);
  assert.match(blockedReport.stdout, /"unparseable": 1/);

  const blockedDry = await runScript('src/scripts/migrate-phone-index.js', blockedUri);
  assert.equal(blockedDry.code, 2);
  assertPrivate(blockedDry.stdout + blockedDry.stderr);
  assert.match(blockedDry.stdout, /"safeToApply": false/);
  assert.match(blockedDry.stdout, /normalized-phone-collisions/);
  assert.match(blockedDry.stdout, /Dry run only/);
  assert.deepEqual((await indexNames(blocked)).filter((name) => name !== '_id_').sort(), ['phone_1', 'phone_unique_present']);

  const blockedApply = await runScript('src/scripts/migrate-phone-index.js', blockedUri, ['--apply']);
  assert.notEqual(blockedApply.code, 0);
  assertPrivate(blockedApply.stdout + blockedApply.stderr);
  assert.match(blockedApply.stderr, /aborted/);
  assert.deepEqual((await indexNames(blocked)).filter((name) => name !== '_id_').sort(), ['phone_1', 'phone_unique_present']);

  const whitespace = client.db('whitespace').collection('users');
  await legacyIndexes(whitespace);
  await whitespace.insertOne({ role: 'customer', phone: '   ' });
  const whitespaceDry = await runScript('src/scripts/migrate-phone-index.js', `${server.getUri()}whitespace`);
  assert.equal(whitespaceDry.code, 2);
  assert.match(whitespaceDry.stdout, /whitespace-only-phones/);
  assert.equal((await indexNames(whitespace)).includes('phone_1'), true);

  const resolved = client.db('resolved').collection('users');
  await legacyIndexes(resolved);
  await resolved.insertMany([
    { role: 'customer', phone: '+919876543210', createdAt: new Date('2024-01-02T00:00:00Z'), isVerified: true, moderationStatus: 'active' },
    { role: 'customer', phone: '+14155552671', createdAt: new Date('2024-02-02T00:00:00Z'), isVerified: true, moderationStatus: 'active' },
    { role: 'provider', phone: '+442071838750', createdAt: new Date('2024-03-02T00:00:00Z'), isVerified: false, moderationStatus: 'active' },
    { role: 'customer', createdAt: new Date('2024-04-02T00:00:00Z'), isVerified: false, moderationStatus: 'active' },
  ]);

  const resolvedDry = await runScript('src/scripts/migrate-phone-index.js', resolvedUri);
  assert.equal(resolvedDry.code, 0);
  assertPrivate(resolvedDry.stdout + resolvedDry.stderr);
  assert.match(resolvedDry.stdout, /"safeToApply": true/);
  assert.match(resolvedDry.stdout, /"blockers": \[\]/);
  assert.equal((await indexNames(resolved)).includes('phone_1'), true);

  const resolvedApply = await runScript('src/scripts/migrate-phone-index.js', resolvedUri, ['--apply']);
  assert.equal(resolvedApply.code, 0, resolvedApply.stderr);
  assertPrivate(resolvedApply.stdout + resolvedApply.stderr);
  assert.match(resolvedApply.stdout, /"hasMatchingPartial": true/);
  assert.match(resolvedApply.stdout, /"legacyNames": \[\]/);
  assert.match(resolvedApply.stdout, /"hasOldTypeOnly": false/);

  const desired = (await resolved.indexes()).find((index) => index.name === 'phone_unique_present');
  assert.equal(desired.unique, true);
  assert.equal(desired.partialFilterExpression.phone.$type, 'string');
  assert.equal(desired.partialFilterExpression.phone.$gt, '');
  assert.equal((await indexNames(resolved)).includes('phone_1'), false);

  const secondApply = await runScript('src/scripts/migrate-phone-index.js', resolvedUri, ['--apply']);
  assert.equal(secondApply.code, 0, secondApply.stderr);
  assert.match(secondApply.stdout, /"hasMatchingPartial": true/);
  assert.equal((await indexNames(resolved)).includes('phone_1'), false);

  await resolved.insertOne({ role: 'customer' });
  await resolved.insertOne({ role: 'customer', phone: null });
  await resolved.insertOne({ role: 'customer', phone: null });
  await resolved.insertOne({ role: 'customer', phone: '' });
  await resolved.insertOne({ role: 'customer', phone: '' });
  let duplicateRejected = false;
  try {
    await resolved.insertOne({ role: 'customer', phone: '+919876543210' });
  } catch (error) {
    duplicateRejected = error.code === 11000;
  }
  assert.equal(duplicateRejected, true);

  let rollbackRejected = false;
  try {
    await resolved.createIndex({ phone: 1 }, { unique: true, name: 'phone_1' });
  } catch (error) {
    rollbackRejected = error.code === 11000;
  }
  assert.equal(rollbackRejected, true);
  assert.equal((await indexNames(resolved)).includes('phone_unique_present'), true);
  assert.equal((await indexNames(resolved)).includes('phone_1'), false);

  console.log('ok phone rehearsal');
} finally {
  await client.close();
  await server.stop();
}
