import { env } from '../config/env.js';
import AdminUser from '../models/AdminUser.js';
import User from '../models/User.js';
import { hashPassword } from '../utils/password.js';
import { newPasswordIssue } from '../validations/passwordPolicy.js';

const ADMIN_NAME = 'ShareWork Admin';

// Phone numbers are unique on User; new admin accounts pick an unused dev number.
const ADMIN_PHONE_PREFIX = '+9199000000';
const ADMIN_PHONE_START = 3;
const ADMIN_PHONE_END = 99;

const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

const adminPasswordIsRejected = (password) => {
  if (!newPasswordIssue(password)) return false;
  console.warn('ADMIN_PASSWORD does not meet the password policy. The admin password was not stored.');
  return true;
};

const resolveFreePhone = async () => {
  const taken = new Set(
    (
      await User.find({ phone: { $regex: `^\\${ADMIN_PHONE_PREFIX}[0-9]{2}$` } })
        .select('phone')
        .lean()
    ).map((item) => item.phone),
  );

  for (let suffix = ADMIN_PHONE_START; suffix <= ADMIN_PHONE_END; suffix += 1) {
    const phone = `${ADMIN_PHONE_PREFIX}${String(suffix).padStart(2, '0')}`;
    if (!taken.has(phone)) {
      return phone;
    }
  }

  return undefined;
};

// Mirror of the legacy AdminUser row created by `npm run seed` (unique per userId).
const linkAdminRecord = async (admin) => {
  try {
    await AdminUser.findOneAndUpdate(
      { userId: admin._id },
      { $setOnInsert: { userId: admin._id } },
      { upsert: true, new: true },
    );
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }
  }
};

/**
 * Seed the admin account from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
 *
 * Follows the `ensureDefaultCategories` pattern: check first, insert only what is
 * missing, tolerate duplicate-key races, and repeat runs safely. Exactly one admin
 * account is kept — a changed `ADMIN_EMAIL` updates the existing admin instead of
 * creating a second account.
 */
export const ensureDefaultAdmin = async ({ resetPassword = false } = {}) => {
  const email = normalizeEmail(env.ADMIN_EMAIL);

  if (!email) {
    console.log('ADMIN_EMAIL is not set; skipping admin account seeding.');
    return null;
  }

  const existingAdmin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1, _id: 1 });

  if (existingAdmin) {
    if (resetPassword && env.ADMIN_PASSWORD && !adminPasswordIsRejected(env.ADMIN_PASSWORD)) {
      existingAdmin.passwordHash = await hashPassword(env.ADMIN_PASSWORD);
    }

    if (existingAdmin.email !== email) {
      const owner = await User.findOne({ email }).select('_id').lean();
      if (owner && String(owner._id) !== String(existingAdmin._id)) {
        console.warn(
          `ADMIN_EMAIL ${email} already belongs to another account; the admin email stays ${existingAdmin.email}.`,
        );
        await existingAdmin.save();
        await linkAdminRecord(existingAdmin);
        return existingAdmin;
      }

      existingAdmin.email = email;
      console.log(`Admin email updated to ${email}.`);
    }

    await existingAdmin.save();
    await linkAdminRecord(existingAdmin);
    return existingAdmin;
  }

  // No admin yet: the account that already owns ADMIN_EMAIL becomes the admin.
  const owner = await User.findOne({ email });

  if (owner) {
    owner.role = 'admin';
    owner.isVerified = true;
    owner.isBanned = false;
    owner.bannedReason = undefined;
    if (resetPassword && env.ADMIN_PASSWORD && !adminPasswordIsRejected(env.ADMIN_PASSWORD)) {
      owner.passwordHash = await hashPassword(env.ADMIN_PASSWORD);
    }
    await owner.save();
    console.log(`Promoted ${email} to admin (ADMIN_EMAIL).`);
    await linkAdminRecord(owner);
    return owner;
  }

  if (!env.ADMIN_PASSWORD) {
    console.warn('ADMIN_PASSWORD is not set; the admin account for ADMIN_EMAIL was not created.');
    return null;
  }

  if (adminPasswordIsRejected(env.ADMIN_PASSWORD)) {
    return null;
  }

  const passwordHash = await hashPassword(env.ADMIN_PASSWORD);
  const phone = await resolveFreePhone();

  try {
    const admin = await User.create({
      name: ADMIN_NAME,
      email,
      phone,
      passwordHash,
      role: 'admin',
      isVerified: true,
    });
    console.log(`Seeded admin account ${email}.`);
    await linkAdminRecord(admin);
    return admin;
  } catch (error) {
    if (error.code !== 11000) {
      throw error;
    }

    // Concurrent seeding won the race; reuse whatever now holds ADMIN_EMAIL or the admin role.
    const raced = (await User.findOne({ email })) || (await User.findOne({ role: 'admin' }));
    if (!raced) {
      throw error;
    }
    console.log(`Admin account for ${email} already exists; nothing to create.`);
    await linkAdminRecord(raced);
    return raced;
  }
};

export default ensureDefaultAdmin;
