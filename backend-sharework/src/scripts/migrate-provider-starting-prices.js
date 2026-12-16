import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { startingPriceForCategory } from '../constants/gigPackages.js';
import ProviderProfile from '../models/ProviderProfile.js';

async function migrateProviderStartingPrices() {
  console.log('Connecting to database...');
  await mongoose.connect(env.MONGODB_URI);

  console.log('Aligning provider starting prices with their primary category...');
  const profiles = await ProviderProfile.find({}).select('categories startingPrice').lean();

  let updated = 0;
  for (const profile of profiles) {
    const expected = startingPriceForCategory(profile.categories?.[0]);
    if (profile.startingPrice === expected) continue;

    await ProviderProfile.updateOne(
      { _id: profile._id },
      { $set: { startingPrice: expected } },
    );
    updated += 1;
  }

  console.log(`Updated ${updated} of ${profiles.length} provider profiles.`);
  await mongoose.disconnect();
  console.log('Migration completed successfully.');
}

migrateProviderStartingPrices().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
