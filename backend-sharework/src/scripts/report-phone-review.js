import { assertExplicitLocalInvocation, invocationEnv } from '../migrations/invocationEnv.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { assertMigrationTargetAllowed, describeMongoTarget } from '../migrations/mongoTarget.js';
import { assertReviewIsPublic, buildPhoneReview } from '../validations/phoneReview.js';

let target;
try {
  assertExplicitLocalInvocation();
  if (env.MONGODB_URI !== invocationEnv.mongodbUri || env.NODE_ENV !== invocationEnv.nodeEnv) {
    throw new Error('Refusing to run because the database target was supplied by .env instead of the command environment.');
  }
  target = describeMongoTarget(invocationEnv.mongodbUri, invocationEnv.nodeEnv);
  assertMigrationTargetAllowed(target);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Phone review target was rejected.');
  process.exit(1);
}
const reportDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.phone-review');

const run = async () => {
  await mongoose.connect(invocationEnv.mongodbUri);
  const users = mongoose.connection.collection('users');
  const docs = await users
    .find({}, { projection: { phone: 1, role: 1, createdAt: 1, isVerified: 1, moderationStatus: 1 } })
    .toArray();
  const review = buildPhoneReview(docs);
  const published = {
    nodeEnv: target.nodeEnv,
    targetClass: target.targetClass,
    databaseName: target.databaseName,
    documents: docs.length,
    collisions: review.collisions,
    unparseable: review.unparseable,
    attention: review.attention,
  };
  assertReviewIsPublic(published);

  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, 'latest.json');
  fs.writeFileSync(reportPath, `${JSON.stringify({
    generatedAt: new Date().toISOString(),
    targetClass: target.targetClass,
    databaseName: target.databaseName,
    documents: docs.length,
    collisions: review.collisions,
    restricted: review.restricted,
  }, null, 2)}\n`, { mode: 0o600 });

  console.log(JSON.stringify(published, null, 2));
  console.log('Read only. No user document was modified. Document ids were written under .phone-review and were not printed here.');
};

run()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Phone review failed.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
