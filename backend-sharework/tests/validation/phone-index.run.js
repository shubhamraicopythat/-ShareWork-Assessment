import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { applyPhoneIndexMigration, planPhoneIndexMigration } from '../../src/migrations/phoneIndex.js';
import { assertMigrationTargetAllowed, describeMongoTarget } from '../../src/migrations/mongoTarget.js';
import { summarizePhoneValues } from '../../src/validations/phoneShapes.js';

const server = await MongoMemoryServer.create();
const client = new MongoClient(server.getUri());

const rejects = async (fn) => {
  try {
    await fn();
    return false;
  } catch (error) {
    return error;
  }
};

try {
  const local = describeMongoTarget('mongodb://127.0.0.1:27017/sharework', 'development');
  assert.equal(local.targetClass, 'local');
  assert.equal(local.databaseName, 'sharework');
  assertMigrationTargetAllowed(local);

  const atlas = describeMongoTarget('mongodb+srv://user:secret@cluster.mongodb.net/sharework', 'development');
  assert.equal(atlas.targetClass, 'atlas');
  assert.equal(JSON.stringify(atlas).includes('secret'), false);
  const atlasError = await rejects(() => {
    assertMigrationTargetAllowed(atlas);
  });
  assert.match(atlasError.message, /Atlas/);
  assert.equal(atlasError.message.includes('secret'), false);

  const productionError = await rejects(() => {
    assertMigrationTargetAllowed(describeMongoTarget('mongodb://127.0.0.1:27017/sharework', 'production'));
  });
  assert.match(productionError.message, /production/);

  await client.connect();
  const users = client.db('phone-index').collection('users');
  await users.createIndex({ phone: 1 }, { unique: true, name: 'phone_1' });
  await users.createIndex(
    { phone: 1 },
    { unique: true, name: 'phone_unique_present', partialFilterExpression: { phone: { $type: 'string' } } },
  );
  await users.insertOne({ email: 'a@sharework.dev', phone: '+919876543210' });
  await users.insertOne({ email: 'blank@sharework.dev' });

  const secondMissing = await rejects(() => users.insertOne({ email: 'blank2@sharework.dev' }));
  assert.equal(secondMissing.code, 11000);

  const before = await planPhoneIndexMigration(users);
  assert.deepEqual(before.legacyNames, ['phone_1']);
  assert.equal(before.hasOldTypeOnly, true);
  assert.equal(before.safeToApply, true);

  await applyPhoneIndexMigration(users);
  await users.insertOne({ email: 'blank2@sharework.dev' });
  await users.insertOne({ email: 'null1@sharework.dev', phone: null });
  await users.insertOne({ email: 'null2@sharework.dev', phone: null });
  await users.insertOne({ email: 'empty1@sharework.dev', phone: '' });
  await users.insertOne({ email: 'empty2@sharework.dev', phone: '' });
  await users.insertOne({ email: 'other@sharework.dev', phone: '+14155552671' });

  const duplicate = await rejects(() => users.insertOne({ email: 'dup@sharework.dev', phone: '+919876543210' }));
  assert.equal(duplicate.code, 11000);

  const after = await applyPhoneIndexMigration(users);
  assert.deepEqual(after.legacyNames, []);
  assert.equal(after.hasMatchingPartial, true);
  assert.equal(after.hasOldTypeOnly, false);
  const names = (await users.indexes()).map((index) => index.name);
  assert.equal(names.includes('phone_1'), false);
  assert.equal(names.includes('phone_unique_present_next'), false);
  const desired = (await users.indexes()).find((index) => index.name === 'phone_unique_present');
  assert.equal(desired.unique, true);
  assert.equal(desired.partialFilterExpression.phone.$type, 'string');
  assert.equal(desired.partialFilterExpression.phone.$gt, '');

  const collision = client.db('phone-index').collection('collision');
  await collision.createIndex({ phone: 1 }, { unique: true, name: 'phone_1' });
  await collision.insertMany([{ phone: '+919876543210' }, { phone: '9876543210' }]);
  const collisionPlan = await planPhoneIndexMigration(collision);
  assert.equal(collisionPlan.safeToApply, false);
  assert.equal(collisionPlan.blockers.includes('normalized-phone-collisions'), true);
  const collisionError = await rejects(() => applyPhoneIndexMigration(collision));
  assert.match(collisionError.message, /normalized-phone-collisions/);
  assert.equal((await collision.indexes()).some((index) => index.name === 'phone_1'), true);

  const unexpected = client.db('phone-index').collection('unexpected');
  await unexpected.createIndex({ phone: 1, email: 1 }, { name: 'phone_email' });
  await unexpected.insertOne({ phone: '+14155552671', email: 'c@sharework.dev' });
  const unexpectedPlan = await planPhoneIndexMigration(unexpected);
  assert.equal(unexpectedPlan.safeToApply, false);
  const unexpectedError = await rejects(() => applyPhoneIndexMigration(unexpected));
  assert.match(unexpectedError.message, /unexpected-phone-index/);
  assert.equal((await unexpected.indexes()).some((index) => index.name === 'phone_email'), true);

  const numeric = client.db('phone-index').collection('numeric');
  await numeric.insertOne({ phone: 919876543210 });
  const numericPlan = await planPhoneIndexMigration(numeric);
  assert.equal(numericPlan.nonString > 0, true);
  assert.equal(numericPlan.safeToApply, false);

  const summary = summarizePhoneValues([
    undefined,
    null,
    '',
    '   ',
    '+919876543210',
    '+91 98765 43210',
    '9876543210',
    '09876543210',
    '919876543210',
    'xx',
    919876543210,
  ]);
  assert.equal(summary.shapes.missing, 1);
  assert.equal(summary.shapes.null, 1);
  assert.equal(summary.shapes.empty, 1);
  assert.equal(summary.shapes.whitespace, 1);
  assert.equal(summary.shapes.e164, 1);
  assert.equal(summary.shapes['punctuated-international'], 1);
  assert.equal(summary.shapes['national-digits'], 1);
  assert.equal(summary.shapes['trunk-prefix'], 1);
  assert.equal(summary.shapes['india-91-prefix'], 1);
  assert.equal(summary.shapes['non-string'], 1);
  assert.equal(summary.normalizedCollisionGroups, 1);
  assert.equal(summary.unparseable, 1);
  assert.equal(JSON.stringify(summary).includes('9876543210'), false);

  console.log('ok phone index migration');
} finally {
  await client.close();
  await server.stop();
}
