// One-off migration: expectedSalary is a monthly figure now, it used to be annual.
// Every stored value is divided by 12 and rounded, so the number reads as ₹/month on
// profiles, review checklists and talent cards. Run it once, before the redeploy that
// ships the monthly labels.
// Usage (from backend-sharework/):
//   node scripts/migrate-salary-to-monthly.mjs          -> dry run, prints counts and samples
//   node scripts/migrate-salary-to-monthly.mjs --apply  -> writes the change
import 'dotenv/config';
import mongoose from 'mongoose';

const apply = process.argv.includes('--apply');
const MIGRATION_ID = 'salary-annual-to-monthly';
const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error('MONGODB_URI is not set (check your .env).');
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
const profiles = db.collection('providerprofiles');
const users = db.collection('users');
const migrations = db.collection('migrations');

const done = await migrations.findOne({ _id: MIGRATION_ID });
if (done) {
  console.log(`Already applied on ${new Date(done.appliedAt).toISOString()}. Nothing to do.`);
  await mongoose.disconnect();
  process.exit(0);
}

const read = (row, path) => path.split('.').reduce((value, key) => value?.[key], row);
const toMonthly = (value) => Math.max(1, Math.round(Number(value) / 12));

const targets = [
  { label: 'Provider profiles', collection: profiles, field: 'expectedSalary' },
  { label: 'Signup drafts (users)', collection: users, field: 'providerOnboardingDraft.expectedSalary' },
];

for (const target of targets) {
  const filter = { [target.field]: { $gt: 0 } };
  const rows = await target.collection.find(filter, { projection: { [target.field]: 1 } }).toArray();
  console.log(`${target.label} with a salary: ${rows.length}`);

  if (!apply) {
    for (const row of rows.slice(0, 3)) {
      const current = read(row, target.field);
      console.log(`  ₹${current}/year -> ₹${toMonthly(current)}/month`);
    }
    continue;
  }

  const ops = rows.map((row) => ({
    updateOne: {
      filter: { _id: row._id },
      update: { $set: { [target.field]: toMonthly(read(row, target.field)) } },
    },
  }));
  if (ops.length === 0) continue;
  const result = await target.collection.bulkWrite(ops);
  console.log(`${target.label}: updated ${result.modifiedCount} document(s).`);
}

if (!apply) {
  console.log('Dry run only. Re-run with --apply to write the change.');
} else {
  await migrations.insertOne({ _id: MIGRATION_ID, appliedAt: new Date() });
  console.log('Migration recorded; it will not run a second time.');
}

await mongoose.disconnect();
