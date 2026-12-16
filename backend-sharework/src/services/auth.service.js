import mongoose from 'mongoose';
import CustomerProfile from '../models/CustomerProfile.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import {
  HOURLY_PRICING_CATEGORY,
  priceRangeForCategory,
  startingPriceForCategory,
} from '../constants/gigPackages.js';

/**
 * Custom pricing: a range-priced category accepts the provider's own figure
 * (clamped to the range). Every other category keeps its fixed start price.
 */
const startingPriceFor = (category, requested) => {
  const range = priceRangeForCategory(category);
  if (!range) return startingPriceForCategory(category);
  const value = Number(requested);
  if (!Number.isFinite(value) || value <= 0) {
    throw new AppError(
      `Set your project price for ${category} (₹${range.min}–₹${range.max}).`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  if (value < range.min || value > range.max) {
    throw new AppError(
      `Choose a project price between ₹${range.min} and ₹${range.max} for ${category}.`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }
  return Math.round(value);
};

/**
 * Influencers price per deliverable, but their public "starts at" figure is
 * always the category minimum (₹2499) so every creator card advertises the
 * same entry price.
 */
const influencerStartingPrice = (category) => priceRangeForCategory(category)?.min;
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { SIGNUP_CONFLICT_MESSAGE } from '../constants/signupConflict.js';
import { PUBLIC_SIGNUP_ROLES } from '../constants/roles.js';
import { phoneLookupValues } from '../validations/phone.js';
import { accountIsRestricted, assertAccountAvailable } from './leakage.service.js';
import { AppError } from '../utils/AppError.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt.js';
import {
  OTP_COOLDOWN_SEC,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESENDS,
  OTP_PURPOSE,
  OTP_RESEND_WINDOW_MS,
  OTP_SELECT,
  buildOtpExpiry,
  clearOtpSlot,
  compareOtp,
  generateOtp,
  getOtpSlot,
  hashOtp,
  invalidateOtpValue,
  isOtpExpired,
  remainingCooldownSec,
} from '../utils/otp.js';
import { comparePassword, hashPassword } from '../utils/password.js';
import { googleEmailAuthority, verifyGoogleCredential } from './googleIdentity.js';
import { toSafeUser } from '../utils/safeUser.js';
import { sendOtpEmail } from './mail.service.js';
import { persistUploads } from './file.service.js';
import { providerCategoryRequirements } from '../constants/providerRequirements.js';

const INVALID_CREDENTIALS = 'Invalid email or password.';
const ACCOUNT_UNAVAILABLE = 'Account is not available';
const INVALID_OTP = 'Invalid OTP';
const EXPIRED_OTP = 'OTP has expired. Request a new code.';
const OTP_LOCKED = 'Too many attempts. Request a new code.';
const OTP_COOLDOWN = 'Please wait before requesting another OTP';
const OTP_RESEND_LIMIT = 'Too many OTP requests. Try again later.';
const EMAIL_NOT_VERIFIED = 'Email verification required';

const PROVIDER_SIGNUP_DEFAULTS = Object.freeze({
  title: 'New Provider',
  availability: {
    onlineStatus: 'offline',
    weeklySchedule: [],
    capacityAvailable: 3,
  },
});

const issueTokens = (user) => ({
  token: signAccessToken(user),
  refreshToken: signRefreshToken(user),
});

const otpSentPayload = (retryAfterSeconds = OTP_COOLDOWN_SEC) => ({
  message: 'OTP sent',
  retryAfterSeconds,
});

const cooldownError = (retryAfterSeconds) =>
  new AppError(OTP_COOLDOWN, HTTP_STATUS.TOO_MANY_REQUESTS, { retryAfterSeconds });

const assignOtp = async (user, purpose) => {
  const slot = getOtpSlot(purpose);
  const now = Date.now();
  const windowStart = user[slot.resendWindowStart];

  if (!windowStart || now - windowStart.getTime() >= OTP_RESEND_WINDOW_MS) {
    user[slot.resendWindowStart] = new Date(now);
    user[slot.resendCount] = 0;
  }

  const wait = remainingCooldownSec(user, purpose);
  if (wait > 0) {
    throw cooldownError(wait);
  }

  if ((user[slot.resendCount] || 0) >= OTP_MAX_RESENDS) {
    throw new AppError(OTP_RESEND_LIMIT, HTTP_STATUS.TOO_MANY_REQUESTS);
  }

  const otp = generateOtp();
  user[slot.hash] = await hashOtp(otp);
  user[slot.expiry] = buildOtpExpiry();
  user[slot.attempts] = 0;
  user[slot.lastSentAt] = new Date(now);
  user[slot.resendCount] = (user[slot.resendCount] || 0) + 1;
  return otp;
};

const consumeOtp = async (user, purpose, otp) => {
  const slot = getOtpSlot(purpose);
  const hash = user[slot.hash];
  const expired = isOtpExpired(user[slot.expiry]);

  if (!hash || expired) {
    invalidateOtpValue(user, purpose);
    await user.save();
    throw new AppError(expired && hash ? EXPIRED_OTP : INVALID_OTP, HTTP_STATUS.BAD_REQUEST);
  }

  const matches = await compareOtp(otp, hash);
  if (matches) {
    return;
  }

  user[slot.attempts] = (user[slot.attempts] || 0) + 1;
  if (user[slot.attempts] >= OTP_MAX_ATTEMPTS) {
    invalidateOtpValue(user, purpose);
    await user.save();
    throw new AppError(OTP_LOCKED, HTTP_STATUS.BAD_REQUEST);
  }

  await user.save();
  throw new AppError(INVALID_OTP, HTTP_STATUS.BAD_REQUEST);
};

const voidOtpEmail = (email, otp, purpose, role) => {
  // Failures are logged inside sendOtpEmail; swallow to avoid unhandled rejections.
  void sendOtpEmail(email, otp, purpose, role).catch(() => undefined);
};

const issueAndSendOtp = async (user, purpose) => {
  const otp = await assignOtp(user, purpose);
  await user.save();
  // Do not block the HTTP response on Resend RTT; OTP is already persisted.
  voidOtpEmail(user.email, otp, purpose, user.role);
  return otpSentPayload();
};

const normalizeCategories = (categories) => {
  const picked = Array.isArray(categories)
    ? categories.map((item) => String(item).trim()).filter(Boolean).slice(0, 1)
    : [];

  if (picked.length === 0) {
    throw new AppError('Choose a category for your services.', HTTP_STATUS.BAD_REQUEST);
  }

  return picked;
};

const normalizeSkills = (skills) => {
  const picked = Array.isArray(skills)
    ? skills.map((item) => String(item).trim()).filter(Boolean).slice(0, 15)
    : [];

  if (picked.length === 0) {
    throw new AppError('Add at least one skill.', HTTP_STATUS.BAD_REQUEST);
  }

  return picked;
};

const createProfile = async (user, session, skills = [], categories, companySize, providerMeta = {}) => {
  const options = session ? { session } : {};

  if (user.role === 'customer') {
    await CustomerProfile.create(
      [
        {
          userId: user._id,
          ...(companySize ? { companySize, companyName: user.name } : {}),
        },
      ],
      options,
    );
    return;
  }

  const providerCategories = normalizeCategories(categories);
  const requirements = providerCategoryRequirements(providerCategories);
  const hourly = providerMeta.hourlyPricing ?? {};
  // Hourly pricing belongs to Hourly Tech Talent only; everyone else is fixed price.
  const hourlyEnabled = providerCategories.includes(HOURLY_PRICING_CATEGORY);
  const projectEnabled = !hourlyEnabled;

  // The profile row is created only after onboarding validation passes.
  // It stays publicly listable under the existing visibility rules.
  const [profile] = await ProviderProfile.create(
    [
      {
        userId: user._id,
        ...PROVIDER_SIGNUP_DEFAULTS,
        ...(providerMeta.title ? { title: providerMeta.title } : {}),
        ...(providerMeta.location ? { location: providerMeta.location } : {}),
        bio: providerMeta.bio ?? '',
        categories: providerCategories,
        // A range-priced category only needs the provider's figure when they sell projects.
        startingPrice: projectEnabled
          ? startingPriceFor(
              providerCategories[0],
              influencerStartingPrice(providerCategories[0]) ?? providerMeta.startingPrice,
            )
          : startingPriceForCategory(providerCategories[0]),
        skills: normalizeSkills(skills),
        subCategories: providerMeta.subCategories ?? [],
        certifications: providerMeta.certifications ?? [],
        education: providerMeta.education ?? [],
        portfolioUrl: providerMeta.portfolioUrl ?? '',
        githubUrl: providerMeta.githubUrl ?? '',
        ...(Array.isArray(providerMeta.languages) && providerMeta.languages.length
          ? { languages: providerMeta.languages }
          : {}),
        aiSkills: providerMeta.aiSkills ?? [],
        startupReady: Boolean(providerMeta.startupReady),
        laidOff: Boolean(providerMeta.laidOff),
        currentCompany: providerMeta.currentCompany ?? '',
        currentDesignation: providerMeta.currentDesignation ?? '',
        pastCompanies: providerMeta.pastCompanies ?? [],
        noticePeriod: providerMeta.noticePeriod ?? '',
        workMode: providerMeta.workMode ?? '',
        preferredCities: providerMeta.preferredCities ?? [],
        openToRelocate: Boolean(providerMeta.openToRelocate),
        ...(providerMeta.influencer ? { influencer: providerMeta.influencer } : {}),
        // Collected for every provider in the signup profile step, not just talent.
        ...(providerMeta.yearsOfExperience !== undefined
          ? { yearsOfExperience: providerMeta.yearsOfExperience }
          : {}),
        ...(requirements.isTalent
          ? {
              experience: providerMeta.experience ?? [],
              employmentPreference: providerMeta.employmentPreference,
              availabilityStatus: providerMeta.availabilityStatus,
              expectedSalary: providerMeta.expectedSalary,
              // Talent listings never carry service or hourly pricing.
              hourlyPricing: { enabled: false, rate: 0, currency: 'INR' },
              projectPricingEnabled: false,
            }
          : {
              hourlyPricing: {
                enabled: hourlyEnabled,
                rate: hourlyEnabled ? Number(hourly.rate) || 0 : 0,
                currency: 'INR',
              },
              projectPricingEnabled: projectEnabled,
            }),
      },
    ],
    options,
  );

  if (requirements.isTalent && providerMeta.linkedResume && profile) {
    profile.set('resume', {
      fileId: providerMeta.linkedResume.fileId,
      originalName: providerMeta.linkedResume.originalName,
      mimeType: providerMeta.linkedResume.mimeType,
      size: providerMeta.linkedResume.size,
      uploadedAt: new Date(),
    });
    await profile.save(options);
  } else if (requirements.isTalent && providerMeta.resume?.dataBase64 && profile) {
    const buffer = Buffer.from(String(providerMeta.resume.dataBase64), 'base64');
    const [stored] = await persistUploads({
      files: [
        {
          originalname: providerMeta.resume.fileName || 'resume.pdf',
          mimetype: 'application/pdf',
          size: buffer.length,
          buffer,
        },
      ],
      ownerId: user._id,
      kind: 'resume',
    });

    if (!stored) {
      throw new AppError('Could not store that resume', HTTP_STATUS.BAD_REQUEST);
    }

    profile.set('resume', {
      fileId: stored.fileId,
      originalName: stored.originalName,
      mimeType: stored.mimeType,
      size: stored.size,
      uploadedAt: new Date(),
    });
    await profile.save(options);
  }

  if (providerMeta.linkedAvatarUrl) {
    user.avatar = providerMeta.linkedAvatarUrl;
    await user.save(options);
  } else if (providerMeta.avatar?.dataBase64) {
    const buffer = Buffer.from(String(providerMeta.avatar.dataBase64), 'base64');
    const [stored] = await persistUploads({
      files: [
        {
          originalname: providerMeta.avatar.fileName || 'avatar.jpg',
          mimetype: providerMeta.avatar.mimeType || 'image/jpeg',
          size: buffer.length,
          buffer,
        },
      ],
      ownerId: user._id,
      kind: 'avatar',
    });

    if (!stored) {
      throw new AppError('Could not store that picture', HTTP_STATUS.BAD_REQUEST);
    }

    user.avatar = `${providerMeta.avatarOrigin ?? ''}/api/files/${stored.fileId}`;
    await user.save(options);
  }
};

export const createProviderProfile = (user, session, skills, categories, providerMeta) =>
  createProfile(user, session, skills, categories, undefined, providerMeta);

const persistSignup = async (userPayload, skills, categories, companySize, providerMeta) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();
    const [user] = await User.create([userPayload], { session });
    await createProfile(user, session, skills, categories, companySize, providerMeta);
    await session.commitTransaction();
    return user;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const persistSignupWithCompensation = async (userPayload, skills, categories, companySize, providerMeta) => {
  const user = await User.create(userPayload);

  try {
    await createProfile(user, undefined, skills, categories, companySize, providerMeta);
    return user;
  } catch (error) {
    await User.deleteOne({ _id: user._id });
    throw error;
  }
};

const createUserWithProfile = async (userPayload, skills, categories, companySize, providerMeta) => {
  try {
    return await persistSignup(userPayload, skills, categories, companySize, providerMeta);
  } catch (error) {
    if (error.code === 11000) {
      throw error;
    }

    const message = String(error.message || '');
    const transactionsUnsupported =
      message.includes('Transaction numbers are only allowed') ||
      message.includes('replica set member') ||
      error.codeName === 'IllegalOperation';

    if (!transactionsUnsupported) {
      throw error;
    }

    return persistSignupWithCompensation(userPayload, skills, categories, companySize, providerMeta);
  }
};

/** The three preset profile pictures served from the frontend's /public/avatars folder. */
const CUSTOMER_AVATARS = Array.from({ length: 3 }, (_, index) => {
  const number = String(index + 1).padStart(2, '0');
  return `/avatars/avatar_${number}.jpg`;
});

/** Every new customer starts on one of the three presets, picked automatically. */
const randomCustomerAvatar = () =>
  CUSTOMER_AVATARS[Math.floor(Math.random() * CUSTOMER_AVATARS.length)];

export const signup = async ({
  name,
  email,
  phone,
  password,
  role,
  companySize,
}) => {
  if (!PUBLIC_SIGNUP_ROLES.includes(role)) {
    throw new AppError('Invalid role', HTTP_STATUS.BAD_REQUEST);
  }

  const phoneCandidates = phone ? phoneLookupValues(phone) : [];
  const [existingEmail, existingPhone] = await Promise.all([
    User.findOne({ email }).select('_id').lean(),
    phoneCandidates.length
      ? User.findOne({ phone: { $in: phoneCandidates } }).select('_id').lean()
      : null,
  ]);
  if (existingEmail || existingPhone) {
    throw new AppError(SIGNUP_CONFLICT_MESSAGE, HTTP_STATUS.CONFLICT);
  }

  const otp = generateOtp();
  const [passwordHash, otpHash] = await Promise.all([hashPassword(password), hashOtp(otp)]);
  const now = new Date();

  const userPayload = {
    name,
    email,
    passwordHash,
    role,
    otp: otpHash,
    otpExpiry: buildOtpExpiry(),
    otpAttempts: 0,
    otpLastSentAt: now,
    otpResendCount: 1,
    otpResendWindowStart: now,
    isVerified: false,
  };
  if (role !== 'provider' && phone) {
    userPayload.phone = phone;
  }
  // Customers start on one of the three preset pictures and can change it later.
  // Providers have no preset: they upload a profile picture, which is mandatory.
  if (role === 'customer') {
    userPayload.avatar = randomCustomerAvatar();
  }

  if (role === 'provider') {
    let user;
    try {
      user = await User.create(userPayload);
    } catch (error) {
      if (error?.code === 11000) {
        throw new AppError(SIGNUP_CONFLICT_MESSAGE, HTTP_STATUS.CONFLICT);
      }
      throw error;
    }

    voidOtpEmail(user.email, otp, OTP_PURPOSE.VERIFY, user.role);

    return {
      user: toSafeUser(user),
      requiresVerification: true,
      ...otpSentPayload(),
    };
  }

  const user = await createUserWithProfile(
    userPayload,
    undefined,
    undefined,
    companySize,
    undefined,
  );

  // Persist first, then send email without blocking signup latency.
  voidOtpEmail(user.email, otp, OTP_PURPOSE.VERIFY, user.role);

  return {
    user: toSafeUser(user),
    requiresVerification: true,
    ...otpSentPayload(),
  };
};

export const refreshSession = async ({ refreshToken }) => {
  let payload;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError('Invalid or expired token', HTTP_STATUS.UNAUTHORIZED);
  }

  if (!payload?.userId) {
    throw new AppError('Invalid or expired token', HTTP_STATUS.UNAUTHORIZED);
  }

  const user = await User.findById(payload.userId);

  if (!user) {
    throw new AppError('Invalid or expired token', HTTP_STATUS.UNAUTHORIZED);
  }

  assertAccountAvailable(user);

  if (!user.isVerified) {
    throw new AppError(EMAIL_NOT_VERIFIED, HTTP_STATUS.FORBIDDEN);
  }

  return {
    user: toSafeUser(user),
    ...issueTokens(user),
  };
};

export const verifyOtp = async ({ email, otp }) => {
  const user = await User.findOne({ email }).select(OTP_SELECT);

  if (!user || accountIsRestricted(user)) {
    throw new AppError(INVALID_OTP, HTTP_STATUS.BAD_REQUEST);
  }

  if (user.isVerified) {
    if (user.role !== 'admin') {
      return { verified: true };
    }

    await consumeOtp(user, OTP_PURPOSE.VERIFY, otp);
    clearOtpSlot(user, OTP_PURPOSE.VERIFY);
    await user.save();

    return {
      verified: true,
      user: toSafeUser(user),
      ...issueTokens(user),
    };
  }

  await consumeOtp(user, OTP_PURPOSE.VERIFY, otp);

  user.isVerified = true;
  clearOtpSlot(user, OTP_PURPOSE.VERIFY);
  await user.save();

  return {
    verified: true,
    user: toSafeUser(user),
    ...issueTokens(user),
  };
};

export const resendOtp = async ({ email, purpose }) => {
  const user = await User.findOne({ email }).select(OTP_SELECT);

  if (purpose === OTP_PURPOSE.VERIFY) {
    if (!user || accountIsRestricted(user)) {
      return otpSentPayload();
    }
    if (user.isVerified && user.role !== 'admin') {
      return otpSentPayload();
    }
  } else if (!user || accountIsRestricted(user)) {
    return otpSentPayload();
  }

  return issueAndSendOtp(user, purpose);
};

export const login = async ({ email, password, role }) => {
  const user = await User.findOne({ email }).select(`+passwordHash ${OTP_SELECT}`);

  if (!user) {
    throw new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
  }

  if (!user.passwordHash) {
    throw new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
  }

  const passwordMatches = await comparePassword(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
  }

  if (role && role !== user.role) {
    throw new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
  }

  assertAccountAvailable(user);

  if (!user.isVerified) {
    let retryAfterSeconds = remainingCooldownSec(user, OTP_PURPOSE.VERIFY) || OTP_COOLDOWN_SEC;

    try {
      const sent = await issueAndSendOtp(user, OTP_PURPOSE.VERIFY);
      retryAfterSeconds = sent.retryAfterSeconds;
    } catch (error) {
      if (error.statusCode !== HTTP_STATUS.TOO_MANY_REQUESTS) {
        throw error;
      }
      retryAfterSeconds = error.details?.retryAfterSeconds || retryAfterSeconds;
    }

    return {
      user: toSafeUser(user),
      requiresVerification: true,
      ...otpSentPayload(retryAfterSeconds),
    };
  }

  if (user.role === 'admin') {
    let retryAfterSeconds = remainingCooldownSec(user, OTP_PURPOSE.VERIFY) || OTP_COOLDOWN_SEC;

    try {
      const sent = await issueAndSendOtp(user, OTP_PURPOSE.VERIFY);
      retryAfterSeconds = sent.retryAfterSeconds;
    } catch (error) {
      if (error.statusCode !== HTTP_STATUS.TOO_MANY_REQUESTS) {
        throw error;
      }
      retryAfterSeconds = error.details?.retryAfterSeconds || retryAfterSeconds;
    }

    return {
      user: toSafeUser(user),
      requiresOtp: true,
      ...otpSentPayload(retryAfterSeconds),
    };
  }

  return {
    user: toSafeUser(user),
    ...issueTokens(user),
  };
};

export const forgotPassword = async ({ email }) => {
  const user = await User.findOne({ email }).select(OTP_SELECT);

  if (user && !accountIsRestricted(user)) {
    try {
      await issueAndSendOtp(user, OTP_PURPOSE.RESET);
    } catch (error) {
      if (error.statusCode !== HTTP_STATUS.TOO_MANY_REQUESTS) {
        throw error;
      }
    }
  }

  return {
    message: 'OTP sent',
  };
};

export const resetPassword = async ({ email, otp, newPassword }) => {
  const user = await User.findOne({ email }).select(`${OTP_SELECT} +passwordHash`);

  if (!user || accountIsRestricted(user)) {
    throw new AppError(INVALID_OTP, HTTP_STATUS.BAD_REQUEST);
  }

  await consumeOtp(user, OTP_PURPOSE.RESET, otp);

  user.passwordHash = await hashPassword(newPassword);
  clearOtpSlot(user, OTP_PURPOSE.RESET);
  await user.save();

  return {
    message: 'Password updated',
  };
};

export const loadProfile = async (user) => {
  if (user.role === 'customer') {
    return CustomerProfile.findOne({ userId: user._id });
  }

  if (user.role === 'provider') {
    return ProviderProfile.findOne({ userId: user._id });
  }

  return null;
};

const GOOGLE_USER_SELECT = `+passwordHash ${OTP_SELECT}`;

const isDuplicateKeyError = (error) => error?.code === 11000 || error?.cause?.code === 11000;

const refuseGoogle = () => {
  throw new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
};

const googleSession = (user, extra = {}) => ({
  user: toSafeUser(user),
  ...issueTokens(user),
  ...extra,
});

const verificationChallenge = async (user, extra = {}) => {
  let retryAfterSeconds = remainingCooldownSec(user, OTP_PURPOSE.VERIFY) || OTP_COOLDOWN_SEC;

  try {
    const sent = await issueAndSendOtp(user, OTP_PURPOSE.VERIFY);
    retryAfterSeconds = sent.retryAfterSeconds;
  } catch (error) {
    if (error.statusCode !== HTTP_STATUS.TOO_MANY_REQUESTS) {
      throw error;
    }
    retryAfterSeconds = error.details?.retryAfterSeconds || retryAfterSeconds;
  }

  return {
    user: toSafeUser(user),
    requiresVerification: true,
    ...otpSentPayload(retryAfterSeconds),
    ...extra,
  };
};

const googleDisplayName = (identity) => {
  const raw = String(identity.name || '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  if (raw.length >= 2) {
    return raw;
  }

  const local = identity.email
    .split('@')[0]
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();
  if (local.length >= 2) {
    return local;
  }

  return 'ShareWork Customer';
};

const findGoogleUser = async (sub, email) => {
  const bySub = await User.findOne({ googleId: sub }).select(GOOGLE_USER_SELECT);
  if (bySub) {
    return bySub;
  }
  if (!email) {
    return null;
  }
  return User.findOne({ email }).select(GOOGLE_USER_SELECT);
};

const ensureCustomerProfile = async (user) => {
  if (user.role !== 'customer') {
    return;
  }

  const existing = await CustomerProfile.exists({ userId: user._id });
  if (existing) {
    return;
  }

  try {
    await createProfile(user);
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
  }
};

const attachGoogleId = async (user, sub, { verify }) => {
  const update = { $set: { googleId: sub } };
  if (verify) {
    update.$set.isVerified = true;
    update.$unset = {
      otp: 1,
      otpExpiry: 1,
      otpAttempts: 1,
      otpLastSentAt: 1,
      otpResendCount: 1,
      otpResendWindowStart: 1,
    };
  }

  return User.findOneAndUpdate(
    {
      _id: user._id,
      role: 'customer',
      $or: [
        { googleId: { $exists: false } },
        { googleId: null },
        { googleId: '' },
        { googleId: sub },
      ],
    },
    update,
    { new: true },
  );
};

const readGoogleIdentity = async (credential) => {
  const payload = await verifyGoogleCredential(credential);
  const authority = googleEmailAuthority(payload.email, payload.hd);
  return {
    sub: payload.sub,
    email: payload.email,
    name: payload.name,
    authoritative: authority.authoritative,
  };
};

const finishGoogleCustomer = async (user, identity, extra = {}) => {
  if (user.role !== 'customer') {
    refuseGoogle();
  }

  assertAccountAvailable(user);

  if (user.googleId && user.googleId !== identity.sub) {
    refuseGoogle();
  }

  if (user.googleId === identity.sub) {
    if (user.isVerified) {
      return googleSession(user, extra);
    }
    return verificationChallenge(user, extra);
  }

  if (identity.authoritative) {
    const linked = await attachGoogleId(user, identity.sub, { verify: !user.isVerified });
    if (!linked) {
      refuseGoogle();
    }
    return googleSession(linked, extra);
  }

  return {
    linkRequired: true,
    email: user.email,
  };
};

const insertGoogleCustomer = async (identity) => {
  const now = new Date();
  const userPayload = {
    name: googleDisplayName(identity),
    email: identity.email,
    role: 'customer',
    googleId: identity.sub,
    avatar: randomCustomerAvatar(),
    isVerified: identity.authoritative,
  };

  let plainOtp;
  if (!identity.authoritative) {
    plainOtp = generateOtp();
    userPayload.otp = await hashOtp(plainOtp);
    userPayload.otpExpiry = buildOtpExpiry();
    userPayload.otpAttempts = 0;
    userPayload.otpLastSentAt = now;
    userPayload.otpResendCount = 1;
    userPayload.otpResendWindowStart = now;
  }

  try {
    const user = await createUserWithProfile(userPayload);
    if (plainOtp) {
      voidOtpEmail(user.email, plainOtp, OTP_PURPOSE.VERIFY, user.role);
    }
    return { user, existing: false };
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const user = await findGoogleUser(identity.sub, identity.email);
    if (!user) {
      throw error;
    }

    await ensureCustomerProfile(user);
    return { user, existing: true };
  }
};

export const googleSignIn = async ({ credential }) => {
  const identity = await readGoogleIdentity(credential);
  const existing = await findGoogleUser(identity.sub, identity.email);

  if (existing) {
    if (existing.role === 'customer') {
      await ensureCustomerProfile(existing);
    }
    return finishGoogleCustomer(existing, identity);
  }

  const created = await insertGoogleCustomer(identity);
  if (created.existing) {
    return finishGoogleCustomer(created.user, identity);
  }

  if (!identity.authoritative) {
    return {
      user: toSafeUser(created.user),
      requiresVerification: true,
      created: true,
      ...otpSentPayload(),
    };
  }

  return googleSession(created.user, { created: true });
};

const providerGoogleName = (identity) => {
  const raw = String(identity.name || '').replace(/\s+/g, ' ').trim().slice(0, 60).trim();
  if (raw.length >= 2) {
    return raw;
  }
  const local = identity.email
    .split('@')[0]
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .slice(0, 60)
    .trim();
  return local.length >= 2 ? local : 'ShareWork Provider';
};

const GOOGLE_PROVIDER_PASSWORD_MESSAGE =
  'An account with this email already exists. Sign in with your email and password.';
const GOOGLE_PROVIDER_CUSTOMER_MESSAGE =
  'This email already belongs to a customer account. Sign in as a customer, or use a different email.';
const GOOGLE_PROVIDER_OTHER_MESSAGE =
  'This email already belongs to another account. Sign in with that account.';

const existingGoogleProvider = async (existing, identity) => {
  assertAccountAvailable(existing);

  if (existing.role === 'customer') {
    throw new AppError(GOOGLE_PROVIDER_CUSTOMER_MESSAGE, HTTP_STATUS.CONFLICT);
  }
  if (existing.role !== 'provider') {
    throw new AppError(GOOGLE_PROVIDER_OTHER_MESSAGE, HTTP_STATUS.CONFLICT);
  }
  if (!existing.googleId || existing.googleId !== identity.sub) {
    throw new AppError(GOOGLE_PROVIDER_PASSWORD_MESSAGE, HTTP_STATUS.CONFLICT);
  }
  if (!existing.isVerified && identity.authoritative) {
    existing.isVerified = true;
    clearOtpSlot(existing, OTP_PURPOSE.VERIFY);
    await existing.save();
  }
  if (existing.isVerified) {
    return googleSession(existing);
  }
  return verificationChallenge(existing);
};

export const googleProviderSignIn = async ({ credential }) => {
  const identity = await readGoogleIdentity(credential);
  const existing = await findGoogleUser(identity.sub, identity.email);
  if (existing) {
    return existingGoogleProvider(existing, identity);
  }

  const now = new Date();
  const userPayload = {
    name: providerGoogleName(identity),
    email: identity.email,
    googleId: identity.sub,
    role: 'provider',
    isVerified: Boolean(identity.authoritative),
  };

  let plainOtp;
  if (!identity.authoritative) {
    plainOtp = generateOtp();
    userPayload.otp = await hashOtp(plainOtp);
    userPayload.otpExpiry = buildOtpExpiry();
    userPayload.otpAttempts = 0;
    userPayload.otpLastSentAt = now;
    userPayload.otpResendCount = 1;
    userPayload.otpResendWindowStart = now;
  }

  try {
    const user = await User.create(userPayload);
    if (plainOtp) {
      voidOtpEmail(user.email, plainOtp, OTP_PURPOSE.VERIFY, user.role);
      return {
        user: toSafeUser(user),
        requiresVerification: true,
        created: true,
        ...otpSentPayload(),
      };
    }
    return googleSession(user, { created: true });
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }
    const raced = await findGoogleUser(identity.sub, identity.email);
    if (!raced) {
      throw error;
    }
    return existingGoogleProvider(raced, identity);
  }
};

const saveGoogleLink = async (user, identity) => {
  if (user.googleId && user.googleId !== identity.sub) {
    refuseGoogle();
  }

  user.googleId = identity.sub;
  user.isVerified = true;
  clearOtpSlot(user, OTP_PURPOSE.VERIFY);

  try {
    await user.save();
  } catch (error) {
    if (!isDuplicateKeyError(error)) {
      throw error;
    }

    const current = await findGoogleUser(identity.sub, identity.email);
    if (!current || current.role !== 'customer' || current.googleId !== identity.sub) {
      refuseGoogle();
    }
    if (!current.isVerified) {
      refuseGoogle();
    }
    return googleSession(current);
  }

  return googleSession(user);
};

export const googleLink = async ({ credential, password, otp, sendOtp }) => {
  const identity = await readGoogleIdentity(credential);
  const user = await findGoogleUser(identity.sub, identity.email);

  if (!user || user.role !== 'customer') {
    refuseGoogle();
  }

  assertAccountAvailable(user);

  if (user.googleId && user.googleId !== identity.sub) {
    refuseGoogle();
  }

  if (sendOtp) {
    return verificationChallenge(user);
  }

  if (user.googleId === identity.sub && user.isVerified) {
    return googleSession(user);
  }

  if (password) {
    if (!user.passwordHash) {
      refuseGoogle();
    }

    const passwordMatches = await comparePassword(password, user.passwordHash);
    if (!passwordMatches) {
      refuseGoogle();
    }

    if (!user.isVerified) {
      return verificationChallenge(user);
    }

    const linked = await attachGoogleId(user, identity.sub, { verify: false });
    if (!linked) {
      refuseGoogle();
    }
    return googleSession(linked);
  }

  await consumeOtp(user, OTP_PURPOSE.VERIFY, otp);
  return saveGoogleLink(user, identity);
};
