// One-off migration: rewrite the old category names that were renamed in CATEGORY_BASE_PRICES.
// Renaming a category in code only seeds the new row; existing rows keep the old string, so
// providers/gigs would stop matching the new category in search and filters.
// Usage (from backend-sharework/):
//   node scripts/migrate-category-renames.mjs          -> dry run, prints counts only
//   node scripts/migrate-category-renames.mjs --apply  -> writes the change
import 'dotenv/config';
import mongoose from 'mongoose';
import { CATEGORY_BASE_PRICES } from '../src/constants/gigPackages.js';

const apply = process.argv.includes('--apply');
const uri = process.env.MONGODB_URI;

if (!uri) {
  console.error('MONGODB_URI is not set (check your .env).');
  process.exit(1);
}

/** Old category name -> current name. Add a line here whenever a category is renamed. */
const RENAMES = Object.freeze({
  Website: 'Website Development',
  App: 'Mobile App Development',
  'AI/ML': 'AI Chatbots',
  'Video Editor': 'Video Editing',
  'Entire IT Management': 'Data Analytics & Research',
  'Instagram Marketing': 'Instagram & Facebook Marketing',
  'Instagram/Facebook Marketing': 'Instagram & Facebook Marketing',
  // Final pricing guide: categories that were renamed or split.
  'AI/ML Development': 'AI Chatbots',
  'Video Editing & Graphic Designing': 'Video Editing',
  'Social Media Management': 'Social Media Account Management',
  'Cloud & DevOps Services': 'Cloud Services',
  'Cyber Security & IT Security': 'Cyber & Tech Security',
  'Data Analytics and Research': 'Data Analytics & Research',
});

/** Retired categories with no replacement: counted only, the owner has to reassign them. */
const UNMAPPED = Object.freeze([]);

const olds = Object.keys(RENAMES);
// $switch over a single value, used inside $map for the array fields.
const renameExpr = (field) => ({
  $switch: {
    branches: olds.map((old) => ({ case: { $eq: [field, old] }, then: RENAMES[old] })),
    default: field,
  },
});
// Order-preserving de-duplication: a provider may hold both the old and the new name.
const uniqueExpr = (arrayExpr) => ({
  $reduce: {
    input: arrayExpr,
    initialValue: [],
    in: {
      $cond: [
        { $in: ['$$this', '$$value'] },
        '$$value',
        { $concatArrays: ['$$value', ['$$this']] },
      ],
    },
  },
});

/** { field: { $in: olds } } for a scalar or an array field. */
const touched = (field) => ({ [field]: { $in: olds } });

await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
const db = mongoose.connection.db;
const providers = db.collection('providerprofiles');
const users = db.collection('users');
const gigs = db.collection('gigs');
const gallery = db.collection('galleryprojects');
const addons = db.collection('provideraddons');

const steps = [
  {
    label: 'Provider profiles',
    collection: providers,
    field: 'categories',
    many: true,
  },
  { label: 'Signup drafts (users)', collection: users, field: 'categories', many: true },
  { label: 'Gigs', collection: gigs, field: 'category', many: false },
  { label: 'Gallery projects', collection: gallery, field: 'categories', many: true },
  { label: 'Provider add-ons', collection: addons, field: 'category', many: false },
];

for (const step of steps) {
  const count = await step.collection.countDocuments(touched(step.field));
  console.log(`${step.label} with an old category name: ${count}`);
}

for (const name of UNMAPPED) {
  const [p, g, gal] = await Promise.all([
    providers.countDocuments({ categories: name }),
    gigs.countDocuments({ category: name }),
    gallery.countDocuments({ categories: name }),
  ]);
  console.log(`Retired "${name}" (no replacement): ${p} profile(s), ${g} gig(s), ${gal} gallery project(s) — reassign manually.`);
}

// Same base price after a rename, so these should be zero unless a package was customised.
const priceMismatches = await gigs
  .find({ category: { $in: Object.values(RENAMES) } }, { projection: { category: 1, 'packages.0.price': 1 } })
  .toArray()
  .then((rows) =>
    rows.filter((row) => {
      const base = CATEGORY_BASE_PRICES[row.category];
      return base !== undefined && row.packages?.[0]?.price !== undefined && row.packages[0].price !== base;
    }),
  );
console.log(`Gigs whose package price no longer matches their category base price: ${priceMismatches.length}`);

if (!apply) {
  console.log('Dry run only. Re-run with --apply to write the change.');
} else {
  for (const step of steps) {
    const patch = step.many
      ? {
          [step.field]: uniqueExpr({
            $map: { input: `$${step.field}`, as: 'value', in: renameExpr('$$value') },
          }),
        }
      : { [step.field]: renameExpr(`$${step.field}`) };
    const result = await step.collection.updateMany(touched(step.field), [{ $set: patch }]);
    console.log(`${step.label}: updated ${result.modifiedCount} document(s).`);
  }
}

await mongoose.disconnect();
