import mongoose from 'mongoose';
import { env } from '../config/env.js';
import Message from '../models/Message.js';
import Project from '../models/Project.js';

async function migrateAgreementNumbers() {
  console.log('Connecting to database...');
  await mongoose.connect(env.MONGODB_URI);

  console.log('Backfilling agreement numbers for messages with type: system_agreement...');
  const msgResult = await Message.updateMany(
    {
      type: 'system_agreement',
      $or: [
        { 'agreementData.agreementNumber': { $exists: false } },
        { 'agreementData.agreementNumber': null },
      ],
    },
    {
      $set: { 'agreementData.agreementNumber': 1 },
    },
  );
  console.log(`Updated ${msgResult.modifiedCount} agreement messages.`);

  console.log('Backfilling agreement numbers for projects...');
  const projResult = await Project.updateMany(
    {
      $or: [
        { agreementNumber: { $exists: false } },
        { agreementNumber: null },
      ],
    },
    {
      $set: { agreementNumber: 1 },
    },
  );
  console.log(`Updated ${projResult.modifiedCount} projects.`);

  await mongoose.disconnect();
  console.log('Migration completed successfully.');
}

migrateAgreementNumbers().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
