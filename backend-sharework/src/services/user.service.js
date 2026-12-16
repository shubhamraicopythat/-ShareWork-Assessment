import Category from '../models/Category.js';
import Gig from '../models/Gig.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import { TALENT_CATEGORY } from '../constants/talent.js';
import { deleteStoredFile, persistUploads } from './file.service.js';
import {
  HOURLY_PRICING_CATEGORY,
  startingPriceForCategory,
} from '../constants/gigPackages.js';
import { normalizeSubCategories } from '../constants/subCategories.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import {
  toPublicCustomerProfile,
  toPublicProviderProfile,
  toPublicUser,
  toSafeCustomerProfile,
  toSafeGig,
  toSafeProviderProfile,
  toSafeTalentResume,
  toSafeUser,
} from '../utils/safeUser.js';
import { providerApprovalHidden } from '../constants/providerApproval.js';
import { loadProfile } from './auth.service.js';
import { ensureDefaultCategories } from './category.service.js';
import { countPublishedProjectsByProvider } from './gallery.service.js';
import { assertAccountAvailable } from './leakage.service.js';
import { assertLiveProviderWrite } from './providerProfileLock.js';
import { assertProviderProfileComplete } from './providerProfileReview.service.js';

/**
 * Status notices the user cut. Kept on the user document so a dismissal survives
 * signing out and back in, on any device.
 */
export const listDismissedNotices = async (userId) => {
  const user = await User.findById(userId).select('dismissedNotices').lean();
  if (!user) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  return { notices: Array.isArray(user.dismissedNotices) ? user.dismissedNotices : [] };
};

export const dismissNotice = async (userId, key) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { $addToSet: { dismissedNotices: key } },
    { new: true, projection: 'dismissedNotices' },
  ).lean();

  if (!user) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  return { notices: Array.isArray(user.dismissedNotices) ? user.dismissedNotices : [] };
};

const serializeOwnerProfile = (user, profile) => {
  if (user.role === 'customer') {
    return toSafeCustomerProfile(profile);
  }

  if (user.role === 'provider') {
    return toSafeProviderProfile(profile);
  }

  return null;
};

export const getCurrentUser = async (userId) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  assertAccountAvailable(user);

  const profile = await loadProfile(user);

  return {
    user: toSafeUser(user),
    profile: serializeOwnerProfile(user, profile),
  };
};

export const updateCurrentUser = async (
  userId,
  {
    name,
    avatar,
    title,
    location,
    bio,
    country,
    skills,
    categories,
    subCategories,
    certifications,
    education,
    experience,
    hourlyPricing,
    projectPricingEnabled,
    yearsOfExperience,
    employmentPreference,
    availabilityStatus,
    expectedSalary,
    portfolioUrl,
    githubUrl,
  },
) => {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  assertAccountAvailable(user);

  if (user.role === 'provider') {
    assertLiveProviderWrite(user);
  }

  if (name !== undefined) {
    user.name = name;
  }

  if (avatar !== undefined) {
    // Providers get an avatar automatically at signup; they can change it any time.
    user.avatar = avatar;
  }

  await user.save();

  const profile = await loadProfile(user);

  if (
    profile &&
    (title !== undefined ||
      location !== undefined ||
      bio !== undefined ||
      country !== undefined ||
      skills !== undefined ||
      categories !== undefined ||
      subCategories !== undefined ||
      certifications !== undefined ||
      education !== undefined ||
      experience !== undefined ||
      hourlyPricing !== undefined ||
      projectPricingEnabled !== undefined ||
      yearsOfExperience !== undefined ||
      employmentPreference !== undefined ||
      availabilityStatus !== undefined ||
      expectedSalary !== undefined ||
      portfolioUrl !== undefined ||
      githubUrl !== undefined)
  ) {
    if (title !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Title is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.title = title;
    }

    if (location !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Location is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.location = location;
    }

    if (bio !== undefined) {
      if (user.role === 'customer' && bio.length > 500) {
        throw new AppError('Bio cannot exceed 500 characters', HTTP_STATUS.BAD_REQUEST);
      }

      profile.bio = bio;
    }

    if (country !== undefined) {
      if (user.role !== 'customer') {
        throw new AppError('Country is only supported on customer profiles', HTTP_STATUS.BAD_REQUEST);
      }

      profile.country = country;
    }

    if (skills !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Skills are only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.skills = Array.isArray(skills) ? skills.slice(0, 20) : [];
    }

    if (certifications !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Certifications are only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.certifications = Array.isArray(certifications) ? certifications.slice(0, 10) : [];
    }

    if (education !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Education is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.education = Array.isArray(education) ? education.slice(0, 10) : [];
    }

    if (experience !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Experience is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.experience = Array.isArray(experience) ? experience.slice(0, 10) : [];
    }

    if (categories !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Categories are only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }

      const picked = Array.isArray(categories)
        ? categories.map((item) => String(item).trim()).filter(Boolean).slice(0, 5)
        : [];

      if (picked.length === 0) {
        throw new AppError('Choose at least one category', HTTP_STATUS.BAD_REQUEST);
      }

      // Providers choose from the marketplace's categories; they cannot invent their own.
      await ensureDefaultCategories();
      const known = await Category.find({ name: { $in: picked }, isActive: true }).select('name').lean();
      const knownNames = new Set(known.map((item) => item.name));
      const unknown = picked.find((name) => !knownNames.has(name));

      if (unknown) {
        throw new AppError(`Unknown category: ${unknown}`, HTTP_STATUS.BAD_REQUEST);
      }

      profile.categories = picked;
      profile.startingPrice = startingPriceForCategory(picked[0]);
    }

    if (subCategories !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Sub-categories are only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
      profile.subCategories = normalizeSubCategories(subCategories);
    }

    // Engagement pricing: project pricing stays on startingPrice, hourly is optional.
    if (hourlyPricing !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Hourly pricing is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }

      const isHourlyCategory = (profile.categories ?? []).includes(HOURLY_PRICING_CATEGORY);
      const enabled = isHourlyCategory && Boolean(hourlyPricing.enabled);
      const rate = Number(hourlyPricing.rate ?? profile.hourlyPricing?.rate ?? 0);

      if (enabled && !(rate >= 99)) {
        throw new AppError('Hourly rate must be at least 99', HTTP_STATUS.BAD_REQUEST);
      }

      profile.hourlyPricing = {
        enabled,
        rate: rate > 0 ? rate : 0,
        currency: 'INR',
      };
    }

    if (projectPricingEnabled !== undefined) {
      if (user.role !== 'provider') {
        throw new AppError('Project pricing is only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }

      profile.projectPricingEnabled = projectPricingEnabled;
    }

    if (user.role !== 'provider') {
      if (
        yearsOfExperience !== undefined ||
        employmentPreference !== undefined ||
        availabilityStatus !== undefined ||
        expectedSalary !== undefined ||
        portfolioUrl !== undefined ||
        githubUrl !== undefined
      ) {
        throw new AppError('Talent details are only supported on provider profiles', HTTP_STATUS.BAD_REQUEST);
      }
    } else {
      if (yearsOfExperience !== undefined) profile.yearsOfExperience = yearsOfExperience;
      if (employmentPreference !== undefined) profile.employmentPreference = employmentPreference;
      if (availabilityStatus !== undefined) profile.availabilityStatus = availabilityStatus;
      if (expectedSalary !== undefined) profile.expectedSalary = expectedSalary;
      if (portfolioUrl !== undefined) profile.portfolioUrl = portfolioUrl;
      if (githubUrl !== undefined) profile.githubUrl = githubUrl;
    }

    const isTalent = (profile.categories ?? []).includes(TALENT_CATEGORY);

    if (isTalent) {
      // Recruitment profiles are published only with a resume and the hiring details
      // customers filter on. They never carry service or hourly pricing.
      if (!profile.resume?.fileId) {
        throw new AppError(
          'Upload a PDF resume before publishing your talent profile',
          HTTP_STATUS.BAD_REQUEST,
        );
      }
      if (profile.yearsOfExperience === undefined || profile.yearsOfExperience === null) {
        throw new AppError('Add your years of experience to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }
      if (!profile.employmentPreference) {
        throw new AppError('Choose an employment preference to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }
      if (!profile.availabilityStatus) {
        throw new AppError('Choose an availability status to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }

      profile.hourlyPricing = { enabled: false, rate: 0, currency: 'INR' };
      profile.projectPricingEnabled = false;
    } else if ((profile.categories ?? []).includes(HOURLY_PRICING_CATEGORY)) {
      // Hourly Tech Talent bills by the hour and never carries project pricing.
      profile.projectPricingEnabled = false;
      if (profile.hourlyPricing?.enabled !== true) {
        throw new AppError('Enable hourly pricing for this category', HTTP_STATUS.BAD_REQUEST);
      }
    } else {
      // Every other category is fixed price and has no hourly option.
      profile.hourlyPricing = { enabled: false, rate: 0, currency: 'INR' };
      profile.projectPricingEnabled = true;
    }

    // Legacy providers predate the approval workflow and keep their existing
    // direct-edit behaviour. Providers awaiting or resubmitting review must
    // fill every field before their profile can be stored.
    if (user.role === 'provider' && user.providerApprovalStatus) {
      assertProviderProfileComplete(user, profile);
    }

    await profile.save();
  }

  return {
    user: toSafeUser(user),
    profile: serializeOwnerProfile(user, profile),
  };
};

export const saveTalentResume = async (userId, file) => {
  if (!file) {
    throw new AppError('Choose a PDF resume to upload', HTTP_STATUS.BAD_REQUEST);
  }

  const user = await User.findById(userId);
  if (!user || user.role !== 'provider') {
    throw new AppError('Only a provider can upload a resume', HTTP_STATUS.FORBIDDEN);
  }

  if (file.mimetype !== 'application/pdf') {
    throw new AppError('Resume must be a PDF', HTTP_STATUS.BAD_REQUEST);
  }

  const profile = await ProviderProfile.findOne({ userId: user._id });
  if (!profile) {
    throw new AppError('Provider profile not found', HTTP_STATUS.NOT_FOUND);
  }

  const [stored] = await persistUploads({
    files: [file],
    ownerId: user._id,
    kind: 'resume',
  });

  if (!stored) {
    throw new AppError('Could not store that resume', HTTP_STATUS.BAD_REQUEST);
  }

  const previous = profile.resume?.fileId;
  profile.set('resume', {
    fileId: stored.fileId,
    originalName: stored.originalName,
    mimeType: stored.mimeType,
    size: stored.size,
    uploadedAt: new Date(),
  });
  await profile.save();

  if (previous) {
    try {
      await deleteStoredFile(previous, { id: String(user._id) });
    } catch {
      // Replacing the resume must not fail because the old object was already gone.
    }
  }

  return { resume: toSafeTalentResume(profile.resume) };
};

export const removeTalentResume = async (userId) => {
  const user = await User.findById(userId);
  if (!user || user.role !== 'provider') {
    throw new AppError('Only a provider can remove a resume', HTTP_STATUS.FORBIDDEN);
  }

  const profile = await ProviderProfile.findOne({ userId: user._id });
  if (!profile) {
    throw new AppError('Provider profile not found', HTTP_STATUS.NOT_FOUND);
  }

  const previous = profile.resume?.fileId;
  profile.set('resume', undefined);
  await profile.save();

  if (previous) {
    try {
      await deleteStoredFile(previous, { id: String(user._id) });
    } catch {
      // The metadata is already gone; an orphaned object must not block removal.
    }
  }

  return { resume: null };
};

export const getPublicProfile = async (userId) => {
  const user = await User.findById(userId);

  if (!user || user.isBanned || user.role === 'admin' || (user.role === 'provider' && providerApprovalHidden(user))) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }

  const profile = await loadProfile(user);

  if (user.role === 'customer') {
    return {
      user: toPublicUser(user),
      profile: toPublicCustomerProfile(profile),
      rating: null,
      gigs: [],
    };
  }

  const gigs = await Gig.find({ providerId: user._id, isActive: true })
    .sort({ createdAt: -1 })
    .lean();

  // The project count on a profile is the number of live projects credited to
  // this provider in the gallery, not a stored counter.
  const liveProjects = (await countPublishedProjectsByProvider([user._id])).get(String(user._id)) ?? 0;

  return {
    user: toPublicUser(user),
    profile: {
      ...toPublicProviderProfile(profile),
      portfolioProjects: liveProjects,
      completedProjects: liveProjects,
    },
    rating: profile?.rating ?? 0,
    gigs: gigs.map(toSafeGig),
  };
};
