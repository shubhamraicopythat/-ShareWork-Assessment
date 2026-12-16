import mongoose from 'mongoose';
import ProviderProfile from '../models/ProviderProfile.js';
import StoredFile from '../models/StoredFile.js';
import User from '../models/User.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { SIGNUP_CONFLICT_MESSAGE } from '../constants/signupConflict.js';
import { TALENT_CATEGORY } from '../constants/talent.js';
import { HOURLY_PRICING_CATEGORY } from '../constants/gigPackages.js';
import { providerCompletionSchema } from '../validations/auth.validation.js';
import { phoneLookupValues } from '../validations/phone.js';
import { AppError } from '../utils/AppError.js';
import { toSafeProviderProfile, toSafeUser } from '../utils/safeUser.js';
import { deleteStoredFile, persistUploads } from './file.service.js';
import { createProviderProfile } from './auth.service.js';

const AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PROFILE_EXISTS = 'Provider profile already exists.';

const transactionsUnsupported = (error) => {
  const message = String(error?.message || '');
  return (
    error?.code === 20
    || message.includes('Transaction numbers are only allowed')
    || message.includes('replica set member')
    || error?.codeName === 'IllegalOperation'
  );
};

const duplicateField = (error) => {
  const pattern = error?.keyPattern || error?.cause?.keyPattern || error?.errorResponse?.keyPattern || {};
  const fromPattern = Object.keys(pattern)[0];
  if (fromPattern) return fromPattern;
  const value = error?.keyValue || error?.cause?.keyValue || error?.errorResponse?.keyValue || {};
  return Object.keys(value)[0] || '';
};

const duplicateCode = (error) => error?.code ?? error?.cause?.code ?? error?.errorResponse?.code;

const isDuplicate = (error) => duplicateCode(error) === 11000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const plainDraft = (draft) => {
  if (!draft) return null;
  const value = typeof draft.toObject === 'function' ? draft.toObject() : { ...draft };
  delete value._id;
  return value;
};

const filePreview = (file, origin) => {
  if (!file) return null;
  return {
    id: String(file._id),
    originalName: file.originalName,
    mimeType: file.mimeType,
    size: file.size,
    url: `${origin}/api/files/${file._id}`,
  };
};

const loadProvider = async (userId) => {
  const user = await User.findById(userId);
  if (!user || user.role !== 'provider') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
  return user;
};

const existingProfile = (userId) => ProviderProfile.findOne({ userId });

const assertStillOnboarding = async (userId) => {
  const profile = await existingProfile(userId);
  if (profile) {
    throw new AppError(PROFILE_EXISTS, HTTP_STATUS.CONFLICT);
  }
};

const ownedFile = async (fileId, userId) => {
  const file = await StoredFile.findById(fileId);
  if (!file || String(file.ownerId) !== String(userId)) {
    throw new AppError('That file is not available on this account.', HTTP_STATUS.BAD_REQUEST);
  }
  return file;
};

const deleteStaged = async (fileId, userId) => {
  if (!fileId) return;
  const onProfile = await ProviderProfile.exists({ userId, 'resume.fileId': fileId });
  if (onProfile) return;
  const owner = await User.findById(userId).select('avatar');
  if (owner?.avatar && String(owner.avatar).includes(String(fileId))) return;
  try {
    await deleteStoredFile(fileId, { id: String(userId) });
  } catch {
    // The draft already points at the replacement. A leftover file can be removed later.
  }
};

const draftRecord = (user) => plainDraft(user.providerOnboardingDraft) ?? { section: 'service' };

export const getOnboardingDraft = async (userId, origin) => {
  const user = await loadProvider(userId);
  await assertStillOnboarding(userId);
  const draft = draftRecord(user);
  const [avatar, resume] = await Promise.all([
    draft.avatarFileId ? StoredFile.findById(draft.avatarFileId) : null,
    draft.resumeFileId ? StoredFile.findById(draft.resumeFileId) : null,
  ]);
  return {
    section: draft.section || 'service',
    draft,
    account: { name: user.name, email: user.email },
    avatar: filePreview(avatar, origin),
    resume: filePreview(resume, origin),
  };
};

const assignDraft = (user, next) => {
  user.providerOnboardingDraft = next;
  user.markModified('providerOnboardingDraft');
};

export const saveOnboardingDraft = async (userId, patch) => {
  const user = await loadProvider(userId);
  await assertStillOnboarding(userId);
  const current = draftRecord(user);
  const next = { ...current, ...patch, updatedAt: new Date() };
  for (const key of ['startingPrice', 'yearsOfExperience', 'hourlyRate', 'expectedSalary', 'avatarFileId', 'resumeFileId']) {
    if (next[key] === null) delete next[key];
  }
  const categories = Object.prototype.hasOwnProperty.call(patch, 'categories')
    ? patch.categories
    : current.categories;
  const leavingTalent = !((categories ?? []).includes(TALENT_CATEGORY));
  const previousResume = current.resumeFileId || null;
  if (leavingTalent && previousResume && Object.prototype.hasOwnProperty.call(patch, 'categories')) {
    delete next.resumeFileId;
  }

  const previousAvatar = current.avatarFileId || null;
  const incomingAvatar = Object.prototype.hasOwnProperty.call(patch, 'avatarFileId')
    ? patch.avatarFileId
    : previousAvatar;
  const incomingResume = next.resumeFileId || null;

  if (incomingAvatar) {
    const file = await ownedFile(incomingAvatar, userId);
    if (file.kind !== 'avatar' || !AVATAR_TYPES.has(file.mimeType)) {
      if (String(file._id) !== String(previousAvatar || '')) {
        await deleteStaged(file._id, userId);
      }
      throw new AppError('Upload a JPG, PNG or WebP picture.', HTTP_STATUS.BAD_REQUEST);
    }
  }
  if (incomingResume) {
    const file = await ownedFile(incomingResume, userId);
    if (file.kind !== 'resume' || file.mimeType !== 'application/pdf') {
      if (String(file._id) !== String(previousResume || '')) {
        await deleteStaged(file._id, userId);
      }
      throw new AppError('Upload your resume as a PDF.', HTTP_STATUS.BAD_REQUEST);
    }
  }

  try {
    assignDraft(user, next);
    await user.save();
  } catch (error) {
    if (incomingAvatar && String(incomingAvatar) !== String(previousAvatar || '')) {
      await deleteStaged(incomingAvatar, userId);
    }
    if (incomingResume && String(incomingResume) !== String(previousResume || '')) {
      await deleteStaged(incomingResume, userId);
    }
    throw error;
  }

  if (previousAvatar && String(previousAvatar) !== String(next.avatarFileId || '')) {
    await deleteStaged(previousAvatar, userId);
  }
  if (previousResume && String(previousResume) !== String(next.resumeFileId || '')) {
    await deleteStaged(previousResume, userId);
  }

  return { section: next.section || 'service', draft: plainDraft(user.providerOnboardingDraft) };
};

export const stageOnboardingResume = async (userId, file) => {
  const user = await loadProvider(userId);
  await assertStillOnboarding(userId);
  if (!file) {
    throw new AppError('Upload a PDF resume.', HTTP_STATUS.BAD_REQUEST);
  }

  const [stored] = await persistUploads({
    files: [file],
    ownerId: userId,
    kind: 'resume',
  });
  if (!stored) {
    throw new AppError('Could not store that resume', HTTP_STATUS.BAD_REQUEST);
  }

  const current = draftRecord(user);
  const previous = current.resumeFileId || null;
  const next = { ...current, resumeFileId: stored.fileId, updatedAt: new Date() };
  try {
    assignDraft(user, next);
    await user.save();
  } catch (error) {
    await deleteStaged(stored.fileId, userId);
    throw error;
  }
  if (previous && String(previous) !== String(stored.fileId)) {
    await deleteStaged(previous, userId);
  }

  return {
    resumeFileId: String(stored.fileId),
    originalName: stored.originalName,
    mimeType: stored.mimeType,
    size: stored.size,
  };
};

const completionInput = (user) => {
  const draft = plainDraft(user.providerOnboardingDraft) ?? {};
  // Only Hourly Tech Talent carries an hourly rate. Project pricing is the
  // default for every other category.
  const hourlyEnabled = (draft.categories ?? []).includes(HOURLY_PRICING_CATEGORY);
  return {
    name: draft.name || user.name,
    phone: draft.phone || '',
    phoneCountry: draft.phoneCountry || undefined,
    location: draft.location || '',
    categories: draft.categories ?? [],
    skills: draft.skills ?? [],
    title: draft.title || '',
    bio: draft.bio || '',
    subCategories: draft.subCategories ?? [],
    certifications: (draft.certifications ?? []).map((item) => ({
      name: item.name,
      issuer: item.issuer,
      year: item.year,
    })),
    education: (draft.education ?? []).map((item) => ({
      degree: item.degree,
      institution: item.institution,
      year: item.year,
    })),
    experience: (draft.experience ?? []).map((item) => ({
      role: item.role,
      company: item.company,
      period: item.period,
      description: item.description,
    })),
    portfolioUrl: draft.portfolioUrl || undefined,
    githubUrl: draft.githubUrl || undefined,
    hourlyPricing: {
      enabled: hourlyEnabled,
      rate: hourlyEnabled ? Number(draft.hourlyRate) || 0 : 0,
      currency: 'INR',
    },
    projectPricingEnabled: !hourlyEnabled,
    startingPrice: draft.startingPrice,
    yearsOfExperience: draft.yearsOfExperience,
    employmentPreference: draft.employmentPreference || undefined,
    availabilityStatus: draft.availabilityStatus || undefined,
    expectedSalary: draft.expectedSalary,
    languages: draft.languages ?? [],
    aiSkills: draft.aiSkills ?? [],
    startupReady: Boolean(draft.startupReady),
    laidOff: Boolean(draft.laidOff),
    currentCompany: draft.currentCompany || '',
    currentDesignation: draft.currentDesignation || '',
    pastCompanies: draft.pastCompanies ?? [],
    noticePeriod: draft.noticePeriod || '',
    workMode: draft.workMode || '',
    preferredCities: draft.preferredCities ?? [],
    openToRelocate: Boolean(draft.openToRelocate),
    influencer: draft.influencer ?? undefined,
    avatarFileId: draft.avatarFileId ? String(draft.avatarFileId) : '',
    resumeFileId: draft.resumeFileId ? String(draft.resumeFileId) : undefined,
  };
};

const finished = async (userId, created) => {
  await User.updateOne({ _id: userId }, { $unset: { providerOnboardingDraft: 1 } });
  const [user, profile] = await Promise.all([
    User.findById(userId),
    ProviderProfile.findOne({ userId }),
  ]);
  return {
    created,
    user: toSafeUser(user),
    profile: toSafeProviderProfile(profile),
  };
};

const insertProfile = async (userId, parsed, avatarFile, resumeFile, origin) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const user = await User.findById(userId).session(session);
    const already = await ProviderProfile.findOne({ userId }).session(session);
    if (already) {
      await session.abortTransaction();
      return { raced: true };
    }
    user.name = parsed.name;
    user.phone = parsed.phone;
    await user.save({ session });
    await createProviderProfile(user, session, parsed.skills, parsed.categories, {
      title: parsed.title,
      location: parsed.location,
      bio: parsed.bio,
      subCategories: parsed.subCategories,
      certifications: parsed.certifications,
      education: parsed.education,
      experience: parsed.experience,
      portfolioUrl: parsed.portfolioUrl,
      githubUrl: parsed.githubUrl,
      hourlyPricing: parsed.hourlyPricing,
      projectPricingEnabled: parsed.projectPricingEnabled,
      startingPrice: parsed.startingPrice,
      yearsOfExperience: parsed.yearsOfExperience,
      employmentPreference: parsed.employmentPreference,
      availabilityStatus: parsed.availabilityStatus,
      expectedSalary: parsed.expectedSalary,
      languages: parsed.languages,
      aiSkills: parsed.aiSkills,
      startupReady: parsed.startupReady,
      laidOff: parsed.laidOff,
      currentCompany: parsed.currentCompany,
      currentDesignation: parsed.currentDesignation,
      pastCompanies: parsed.pastCompanies,
      noticePeriod: parsed.noticePeriod,
      workMode: parsed.workMode,
      preferredCities: parsed.preferredCities,
      openToRelocate: parsed.openToRelocate,
      influencer: parsed.influencer,
      linkedAvatarUrl: `${origin}/api/files/${avatarFile._id}`,
      linkedResume: resumeFile
        ? {
            fileId: resumeFile._id,
            originalName: resumeFile.originalName,
            mimeType: resumeFile.mimeType,
            size: resumeFile.size,
          }
        : undefined,
    });
    await session.commitTransaction();
    return { raced: false };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export const completeOnboarding = async (userId, origin) => {
  const profile = await existingProfile(userId);
  if (profile) {
    return finished(userId, false);
  }

  const user = await loadProvider(userId);
  let parsed;
  try {
    parsed = providerCompletionSchema.parse(completionInput(user));
  } catch (error) {
    throw error;
  }

  const phoneTaken = await User.findOne({
    _id: { $ne: userId },
    phone: { $in: phoneLookupValues(parsed.phone, parsed.phoneCountry) },
  })
    .select('_id')
    .lean();
  if (phoneTaken) {
    throw new AppError(SIGNUP_CONFLICT_MESSAGE, HTTP_STATUS.CONFLICT);
  }

  const avatarFile = await ownedFile(parsed.avatarFileId, userId);
  if (avatarFile.kind !== 'avatar' || !AVATAR_TYPES.has(avatarFile.mimeType)) {
    throw new AppError('Upload a JPG, PNG or WebP picture.', HTTP_STATUS.BAD_REQUEST);
  }

  let resumeFile = null;
  if (parsed.resumeFileId) {
    resumeFile = await ownedFile(parsed.resumeFileId, userId);
    if (resumeFile.kind !== 'resume' || resumeFile.mimeType !== 'application/pdf') {
      throw new AppError('Upload your resume as a PDF.', HTTP_STATUS.BAD_REQUEST);
    }
  }

  const profileMeta = {
    title: parsed.title,
    location: parsed.location,
    bio: parsed.bio,
    subCategories: parsed.subCategories,
    certifications: parsed.certifications,
    education: parsed.education,
    experience: parsed.experience,
    portfolioUrl: parsed.portfolioUrl,
    githubUrl: parsed.githubUrl,
    hourlyPricing: parsed.hourlyPricing,
    projectPricingEnabled: parsed.projectPricingEnabled,
    startingPrice: parsed.startingPrice,
    yearsOfExperience: parsed.yearsOfExperience,
    employmentPreference: parsed.employmentPreference,
    availabilityStatus: parsed.availabilityStatus,
    expectedSalary: parsed.expectedSalary,
    languages: parsed.languages,
    aiSkills: parsed.aiSkills,
    startupReady: parsed.startupReady,
    laidOff: parsed.laidOff,
    currentCompany: parsed.currentCompany,
    currentDesignation: parsed.currentDesignation,
    pastCompanies: parsed.pastCompanies,
    noticePeriod: parsed.noticePeriod,
    workMode: parsed.workMode,
    preferredCities: parsed.preferredCities,
    openToRelocate: parsed.openToRelocate,
    influencer: parsed.influencer,
    linkedAvatarUrl: `${origin}/api/files/${avatarFile._id}`,
    linkedResume: resumeFile
      ? {
          fileId: resumeFile._id,
          originalName: resumeFile.originalName,
          mimeType: resumeFile.mimeType,
          size: resumeFile.size,
        }
      : undefined,
  };

  try {
    const result = await insertProfile(userId, parsed, avatarFile, resumeFile, origin);
    if (result.raced) {
      return finished(userId, false);
    }
  } catch (error) {
    if (transactionsUnsupported(error)) {
      const current = await User.findById(userId);
      const already = await existingProfile(userId);
      if (already) {
        return finished(userId, false);
      }
      try {
        current.name = parsed.name;
        current.phone = parsed.phone;
        await current.save();
        await createProviderProfile(current, undefined, parsed.skills, parsed.categories, profileMeta);
      } catch (createError) {
        if (isDuplicate(createError) && duplicateField(createError) !== 'phone') {
          const winner = await existingProfile(userId);
          if (winner) {
            return finished(userId, false);
          }
        }
        if (isDuplicate(createError) && duplicateField(createError) === 'phone') {
          throw new AppError(SIGNUP_CONFLICT_MESSAGE, HTTP_STATUS.CONFLICT);
        }
        throw createError;
      }
      return finished(userId, true);
    }
    const retryable = error?.code === 112
      || error?.codeName === 'WriteConflict'
      || error?.errorLabels?.includes?.('TransientTransactionError');
    if (retryable) {
      const winner = await existingProfile(userId);
      if (winner) {
        return finished(userId, false);
      }
    }
    if (!isDuplicate(error)) {
      throw error;
    }
    if (duplicateField(error) === 'phone') {
      throw new AppError(SIGNUP_CONFLICT_MESSAGE, HTTP_STATUS.CONFLICT);
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const winner = await existingProfile(userId);
      if (winner) {
        return finished(userId, false);
      }
      await wait(40);
    }
    throw error;
  }

  try {
    return await finished(userId, true);
  } catch (error) {
    const winner = await existingProfile(userId);
    if (!winner) {
      throw error;
    }
    return {
      created: true,
      user: toSafeUser(await User.findById(userId)),
      profile: toSafeProviderProfile(winner),
    };
  }
};
