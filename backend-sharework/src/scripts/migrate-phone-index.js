import { assertExplicitLocalInvocation, invocationEnv } from '../migrations/invocationEnv.js';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { assertMigrationTargetAllowed, describeMongoTarget } from '../migrations/mongoTarget.js';
import { applyPhoneIndexMigration, planPhoneIndexMigration } from '../migrations/phoneIndex.js';

const apply = process.argv.includes('--apply');

let target;
try {
  assertExplicitLocalInvocation();
  if (env.MONGODB_URI !== invocationEnv.mongodbUri || env.NODE_ENV !== invocationEnv.nodeEnv) {
    throw new Error('Refusing to run because the database target was supplied by .env instead of the command environment.');
  }
  target = describeMongoTarget(invocationEnv.mongodbUri, invocationEnv.nodeEnv);
  assertMigrationTargetAllowed(target);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Phone migration target was rejected.');
  process.exit(1);
}

const run = async () => {
  await mongoose.connect(invocationEnv.mongodbUri);
  const collection = mongoose.connection.collection('users');
  const plan = apply ? await applyPhoneIndexMigration(collection) : await planPhoneIndexMigration(collection);

  console.log(JSON.stringify({
    mode: apply ? 'apply' : 'dry-run',
    nodeEnv: target.nodeEnv,
    targetClass: target.targetClass,
    databaseName: target.databaseName,
    legacyNames: plan.legacyNames,
    hasMatchingPartial: plan.hasMatchingPartial,
    hasOldTypeOnly: plan.hasOldTypeOnly,
    unexpectedNames: plan.unexpectedNames,
    duplicateCount: plan.duplicateCount,
    normalizedCollisionGroups: plan.normalizedCollisionGroups,
    normalizedCollisionDocuments: plan.normalizedCollisionDocuments,
    unparseable: plan.unparseable,
    shapes: plan.shapes,
    missing: plan.missing,
    nullCount: plan.nullCount,
    emptyString: plan.emptyString,
    whitespaceOnly: plan.whitespaceOnly,
    nonString: plan.nonString,
    blockers: plan.blockers,
    safeToApply: plan.safeToApply,
  }, null, 2));

  if (!apply) {
    console.log('Dry run only. No indexes were changed.');
  }
  if (!plan.safeToApply) {
    process.exitCode = 2;
  }
};

run()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Phone index migration failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
