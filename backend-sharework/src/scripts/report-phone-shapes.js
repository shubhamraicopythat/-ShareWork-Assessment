import { assertExplicitLocalInvocation, invocationEnv } from '../migrations/invocationEnv.js';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { assertMigrationTargetAllowed, describeMongoTarget } from '../migrations/mongoTarget.js';
import { summarizePhoneValues } from '../validations/phoneShapes.js';

let target;
try {
  assertExplicitLocalInvocation();
  if (env.MONGODB_URI !== invocationEnv.mongodbUri || env.NODE_ENV !== invocationEnv.nodeEnv) {
    throw new Error('Refusing to run because the database target was supplied by .env instead of the command environment.');
  }
  target = describeMongoTarget(invocationEnv.mongodbUri, invocationEnv.nodeEnv);
  assertMigrationTargetAllowed(target);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Phone shape report target was rejected.');
  process.exit(1);
}

const run = async () => {
  await mongoose.connect(invocationEnv.mongodbUri);
  const users = mongoose.connection.collection('users');
  const docs = await users.find({}, { projection: { _id: 0, phone: 1 } }).toArray();
  const summary = summarizePhoneValues(docs.map((doc) => doc.phone));
  console.log(JSON.stringify({
    nodeEnv: target.nodeEnv,
    targetClass: target.targetClass,
    databaseName: target.databaseName,
    documents: docs.length,
    shapes: summary.shapes,
    unparseable: summary.unparseable,
    normalizedCollisionGroups: summary.normalizedCollisionGroups,
    normalizedCollisionDocuments: summary.normalizedCollisionDocuments,
  }, null, 2));
  console.log('No phone values were printed. Records were not modified.');
};

run()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Phone shape report failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
