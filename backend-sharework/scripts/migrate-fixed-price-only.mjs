// One-off migration: reduce every existing gig to a single "Fixed price" package.
// The first package of every gig (the lowest tier, always stored first) is kept and renamed.
// Usage (from backend-sharework/):
//   node scripts/migrate-fixed-price-only.mjs          -> dry run, prints counts only
//   node scripts/migrate-fixed-price-only.mjs --apply  -> writes the change
import 'dotenv/config';
import mongoose from 'mongoose';

const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI;
const PACKAGE_NAME = 'Fixed price';

if (!uri) {
  console.error('MONGODB_URI is not set (check your .env).');
  process.exit(1);
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
const gigs = db.collection('gigs');
const projects = db.collection('projects');

const needsMigration = {
  'packages.0': { $exists: true },
  $expr: {
    $or: [
      { $ne: [{ $size: '$packages' }, 1] },
      { $ne: [{ $arrayElemAt: ['$packages.name', 0] }, PACKAGE_NAME] },
    ],
  },
};
const gigCount = await gigs.countDocuments(needsMigration);
console.log(`Gigs to convert to a single "${PACKAGE_NAME}" package: ${gigCount}`);

// Unfunded projects priced at an amount that is no longer valid would fail escrow funding.
const validPrices = [999, 1499, 1999, 2999, 9999];
const stranded = await projects.countDocuments({
  status: 'agreement_pending',
  'escrow.status': 'pending',
  fixedPrice: { $nin: validPrices },
});
console.log(`Unfunded projects priced at a no-longer-valid amount (review manually): ${stranded}`);

if (!apply) {
  console.log('Dry run only. Re-run with --apply to write the change.');
} else {
  const result = await gigs.updateMany(needsMigration, [
    {
      $set: {
        packages: [
          { $mergeObjects: [{ $arrayElemAt: ['$packages', 0] }, { name: PACKAGE_NAME }] },
        ],
      },
    },
  ]);
  console.log(`Converted ${result.modifiedCount} gig(s).`);
}

await mongoose.disconnect();
