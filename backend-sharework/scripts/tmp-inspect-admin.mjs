import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import User from '../src/models/User.js';

const run = async () => {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  const total = await User.countDocuments({});
  const byRole = await User.aggregate([{ $group: { _id: '$role', n: { $sum: 1 } } }]);
  const seedEmails = ['customer@sharework.dev', 'provider@sharework.dev', 'admin@sharework.dev'];
  const seedCount = await User.countDocuments({ email: { $in: seedEmails } });
  const nonSeedCount = await User.countDocuments({ email: { $nin: seedEmails } });
  const admin = await User.findOne({ email: 'admin@sharework.dev' })
    .select('email role isVerified isBanned createdAt passwordHash');
  console.log(JSON.stringify({
    db: mongoose.connection.name,
    total,
    byRole,
    seedCount,
    nonSeedCount,
    admin: admin ? {
      email: admin.email,
      role: admin.role,
      isVerified: admin.isVerified,
      isBanned: admin.isBanned,
      createdAt: admin.createdAt,
      currentPasswordHash: admin.passwordHash,
    } : null,
  }, null, 2));
  await mongoose.disconnect();
};

run().catch((e) => { console.error('ERR', e.message); process.exit(1); });
