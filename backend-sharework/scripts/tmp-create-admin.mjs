import dns from 'node:dns';
dns.setServers(['8.8.8.8', '1.1.1.1']);
import mongoose from 'mongoose';
import { env } from '../src/config/env.js';
import User from '../src/models/User.js';
import AdminUser from '../src/models/AdminUser.js';
import { hashPassword, comparePassword } from '../src/utils/password.js';
import { newPasswordIssue } from '../src/validations/passwordPolicy.js';

const ADMIN = {
  email: 'admin@sharework.dev',
  phone: '+919900000003',
  name: 'Dev Admin',
};
const ADMIN_PASSWORD = 'ShareWorkDev1!';

const run = async () => {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });

  try {
    // Never steal a phone number already used by another account.
    const phoneOwner = await User.findOne({ phone: ADMIN.phone }).select('email');
    let phone = ADMIN.phone;
    if (phoneOwner && phoneOwner.email !== ADMIN.email) {
      phone = '+919900000093';
      console.log(`phone ${ADMIN.phone} owned by ${phoneOwner.email}; using ${phone}`);
    }

    const passwordIssue = newPasswordIssue(ADMIN_PASSWORD);
    if (passwordIssue) {
      console.error(passwordIssue);
      process.exitCode = 1;
      return;
    }

    const passwordHash = await hashPassword(ADMIN_PASSWORD);

    const existing = await User.findOne({ email: ADMIN.email });
    let admin;

    if (existing) {
      existing.name = ADMIN.name;
      existing.phone = phone;
      existing.role = 'admin';
      existing.passwordHash = passwordHash;
      existing.isVerified = true;
      existing.isBanned = false;
      existing.bannedReason = undefined;
      await existing.save();
      admin = existing;
      console.log(`updated existing user ${ADMIN.email}`);
    } else {
      admin = await User.create({
        name: ADMIN.name,
        email: ADMIN.email,
        phone,
        passwordHash,
        role: 'admin',
        isVerified: true,
      });
      console.log(`created admin user ${ADMIN.email}`);
    }

    await AdminUser.findOneAndUpdate(
      { userId: admin._id },
      { $setOnInsert: { userId: admin._id } },
      { upsert: true, new: true },
    );

    const check = await User.findById(admin._id).select('+passwordHash');
    const ok = await comparePassword(ADMIN_PASSWORD, check.passwordHash);
    console.log(`password verifies: ${ok}`);
    if (!ok) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

run().catch((e) => { console.error('ERR', e.message); process.exit(1); });
