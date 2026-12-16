import { DISCOVERY_PAGE_SIZE, SEARCH_PAGE_SIZE } from '../constants/pagination.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import Category from '../models/Category.js';
import Gig from '../models/Gig.js';
import ProviderProfile from '../models/ProviderProfile.js';
import { Types } from 'mongoose';
import User from '../models/User.js';
import { toDiscoveryProvider, toSafeGig } from '../utils/safeUser.js';
import { visibleProviderFields, visibleProviderUserFields } from '../constants/providerApproval.js';
import { TALENT_CATEGORY } from '../constants/talent.js';
import { assertKnownCategory, ensureDefaultCategories } from './category.service.js';
import { countPublishedProjectsByProvider } from './gallery.service.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Providers who have at least one active gig matching the filter. A provider's gigs
// count for discovery even when the gig category differs from the profile category.
const providerIdsWithActiveGigs = async (gigFilter) =>
  Gig.distinct('providerId', { isActive: true, ...gigFilter });

const buildDiscoveryMatch = async ({
  category,
  subcategory,
  budgetMin,
  budgetMax,
  rating,
  online,
  search,
  engagement,
  minExperience,
  location,
  employment,
  availability,
}) => {
  const match = {};
  const and = [];
  let searchPattern = '';

  // A talent profile without a resume is a draft, not a published candidate.
  and.push({
    $or: [
      { categories: { $ne: TALENT_CATEGORY } },
      { 'resume.fileId': { $exists: true } },
    ],
  });
  let searchGigProviderIds = [];

  // Hourly talent is not a category: it is a pricing mode providers enable on
  // their existing profile. Recruitment profiles are never hourly services.
  if (engagement === 'hourly') {
    match['hourlyPricing.enabled'] = true;
    match['hourlyPricing.rate'] = { $gt: 0 };
    and.push({ categories: { $ne: TALENT_CATEGORY } });
  }

  // Recruitment profiles live only in their own directory. Ordinary service
  // searches must not surface them as service providers.
  if (category !== TALENT_CATEGORY) {
    and.push({ categories: { $ne: TALENT_CATEGORY } });
  }

  if (category) {
    const gigProviderIds = await providerIdsWithActiveGigs({ category });
    and.push({ $or: [{ categories: category }, { userId: { $in: gigProviderIds } }] });

    // A candidate is not published in the directory until a resume is on file.
    if (category === TALENT_CATEGORY) {
      and.push({ 'resume.fileId': { $exists: true } });
    }
  }

  // Specific subcategory: match providers who chose that sub OR "Whole"
  // (Whole means they appear under every subcategory of their category).
  if (subcategory && subcategory !== 'Whole') {
    and.push({ $or: [{ subCategories: subcategory }, { subCategories: 'Whole' }] });
  }

  if (rating !== undefined) {
    match.rating = { $gte: rating };
  }

  if (budgetMin !== undefined || budgetMax !== undefined) {
    match.startingPrice = {};
    if (budgetMin !== undefined) {
      match.startingPrice.$gte = budgetMin;
    }
    if (budgetMax !== undefined) {
      match.startingPrice.$lte = budgetMax;
    }
  }

  if (online) {
    match['availability.onlineStatus'] = online;
  }

  // Talent-directory filters, applied in MongoDB so pagination stays correct.
  if (minExperience !== undefined) {
    match.yearsOfExperience = { $gte: minExperience };
  }
  if (location) {
    match.location = { $regex: escapeRegex(location), $options: 'i' };
  }
  if (employment) {
    match.employmentPreference = employment;
  }
  if (availability) {
    match.availabilityStatus = availability;
  }

  if (search) {
    searchPattern = escapeRegex(search);
    searchGigProviderIds = await providerIdsWithActiveGigs({
      $or: [
        { title: { $regex: searchPattern, $options: 'i' } },
        { category: { $regex: searchPattern, $options: 'i' } },
      ],
    });
  }

  if (and.length > 0) {
    match.$and = and;
  }

  return { match, searchPattern, searchGigProviderIds };
};

// When a provider is listed because of a gig in the requested category, make that
// category the first one so the existing card badge shows where they were found.
const withRequestedCategory = (provider, category) => {
  if (!category || provider.categories.includes(category)) {
    return provider;
  }
  return { ...provider, categories: [category, ...provider.categories] };
};

const DISCOVERY_VISIBLE_MATCH = visibleProviderUserFields;

/**
 * Overrides the stored portfolio/completed counters with the number of live
 * projects this provider is credited on in the Live Projects gallery, so the
 * card and the profile always match what visitors can actually open.
 */
const withLiveProjectCounts = async (providers = []) => {
  if (providers.length === 0) return providers;
  const counts = await countPublishedProjectsByProvider(providers.map((item) => item.id));
  return providers.map((item) => {
    const count = counts.get(String(item.id)) ?? 0;
    return { ...item, portfolioProjects: count, completedProjects: count };
  });
};

// Search runs after the user lookup so a candidate can be found by full name as
// well as by title, bio, skills, category or gig.
const buildDiscoveryPostMatch = (searchPattern, gigProviderIds) => {
  if (!searchPattern) return DISCOVERY_VISIBLE_MATCH;

  const regex = { $regex: searchPattern, $options: 'i' };
  return {
    $and: [
      DISCOVERY_VISIBLE_MATCH,
      {
        $or: [
          { title: regex },
          { bio: regex },
          { skills: regex },
          { categories: regex },
          { userId: { $in: gigProviderIds } },
          { 'user.name': regex },
        ],
      },
    ],
  };
};

const providerUserLookup = {
  $lookup: {
    from: 'users',
    localField: 'userId',
    foreignField: '_id',
    as: 'user',
  },
};

export const discoverProviders = async (query) => {
  if (query.category) {
    await assertKnownCategory(query.category);
  }
  const page = query.page;
  const skip = (page - 1) * DISCOVERY_PAGE_SIZE;
  const { match, searchPattern, searchGigProviderIds } = await buildDiscoveryMatch(query);

  const [result] = await ProviderProfile.aggregate([
    { $match: match },
    providerUserLookup,
    { $unwind: '$user' },
    { $match: buildDiscoveryPostMatch(searchPattern, searchGigProviderIds) },
    { $sort: { rating: -1, _id: 1 } },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        items: [{ $skip: skip }, { $limit: DISCOVERY_PAGE_SIZE }],
      },
    },
  ]);

  const total = result?.metadata?.[0]?.total ?? 0;
  const providers = await withLiveProjectCounts(
    (result?.items ?? []).map((item) =>
      withRequestedCategory(toDiscoveryProvider(item, item.user), query.category),
    ),
  );

  return {
    providers,
    total,
    page,
  };
};

/**
 * Public search (no auth) used by the landing page.
 * Same visibility rules and ranking as discoverProviders.
 */
export const searchProviders = async (query) => {
  if (query.category) {
    await assertKnownCategory(query.category);
  }
  const page = query.page;
  const skip = (page - 1) * SEARCH_PAGE_SIZE;
  const { match, searchPattern, searchGigProviderIds } = await buildDiscoveryMatch(query);

  const [result] = await ProviderProfile.aggregate([
    { $match: match },
    providerUserLookup,
    { $unwind: '$user' },
    { $match: buildDiscoveryPostMatch(searchPattern, searchGigProviderIds) },
    { $sort: { rating: -1, _id: 1 } },
    {
      $facet: {
        metadata: [{ $count: 'total' }],
        items: [{ $skip: skip }, { $limit: SEARCH_PAGE_SIZE }],
      },
    },
  ]);

  const total = result?.metadata?.[0]?.total ?? 0;
  const providers = await withLiveProjectCounts(
    (result?.items ?? []).map((item) =>
      withRequestedCategory(toDiscoveryProvider(item, item.user), query.category),
    ),
  );

  return {
    providers,
    total,
    page,
  };
};

/**
 * Popular categories for the public search page: active categories with unique visible provider counts.
 * When `search` is provided only categories whose name matches it are returned.
 */
/**
 * Public card for a single provider, used when somebody opens a shared profile
 * link before signing in. Returns null unless the provider is publicly visible.
 */
export const publicProviderCard = async (id) => {
  if (!Types.ObjectId.isValid(id)) return null;

  const [item] = await ProviderProfile.aggregate([
    { $match: { userId: new Types.ObjectId(id) } },
    providerUserLookup,
    { $unwind: '$user' },
    { $match: DISCOVERY_VISIBLE_MATCH },
    { $limit: 1 },
  ]);

  if (!item) {
    return null;
  }

  // Talent profiles are public only once their resume has been uploaded.
  if (
    (item.categories ?? []).includes(TALENT_CATEGORY) &&
    !item.resume?.fileId
  ) {
    return null;
  }

  // A shared profile needs more than the card: services, portfolio and
  // background make the profile useful before the visitor signs in.
  const gigs = await Gig.find({ providerId: item.userId, isActive: true })
    .sort({ createdAt: -1 })
    .limit(6)
    .lean();
  const [withCounts] = await withLiveProjectCounts([toDiscoveryProvider(item, item.user)]);

  return {
    ...withCounts,
    experienceLevel: item.experienceLevel ?? '',
    languages: item.languages ?? [],
    education: item.education ?? [],
    certifications: item.certifications ?? [],
    portfolio: item.portfolio ?? [],
    responseTime: item.responseTime ?? 0,
    memberSince: item.user.createdAt ?? null,
    gigs: gigs.map(toSafeGig),
  };
};

/**
 * Resume metadata for an authenticated customer. The PDF bytes stay behind
 * /api/files/:id, which applies the same role check.
 */
export const getTalentResume = async (user, providerId) => {
  if (!user?.id) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }
  if (!['customer', 'admin'].includes(user.role)) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
  if (!Types.ObjectId.isValid(providerId)) {
    throw new AppError('Resume not found', HTTP_STATUS.NOT_FOUND);
  }

  const profile = await ProviderProfile.findOne({ userId: providerId })
    .select('resume categories')
    .lean();

  if (
    !profile ||
    !(profile.categories ?? []).includes(TALENT_CATEGORY) ||
    !profile.resume?.fileId
  ) {
    throw new AppError('Resume not found', HTTP_STATUS.NOT_FOUND);
  }

  return {
    file: {
      id: String(profile.resume.fileId),
      originalName: profile.resume.originalName || 'resume.pdf',
      mimeType: profile.resume.mimeType || 'application/pdf',
      size: Number(profile.resume.size) || 0,
      url: `/api/files/${profile.resume.fileId}`,
    },
  };
};

/** Every active category, busiest first. Kept independent of any search term. */
export const listPopularCategories = async () => {
  await ensureDefaultCategories();

  const rows = await ProviderProfile.aggregate([
    { $match: { categories: { $exists: true, $ne: [] } } },
    { $unwind: '$categories' },
    providerUserLookup,
    { $unwind: '$user' },
    { $match: DISCOVERY_VISIBLE_MATCH },
    {
      $group: {
        _id: '$categories',
        providerIds: { $addToSet: '$userId' },
      },
    },
  ]);

  const providerSets = new Map();
  for (const row of rows) {
    if (row._id) {
      providerSets.set(row._id, new Set(row.providerIds.map(String)));
    }
  }

  // Providers also appear under the category of each of their active gigs.
  const gigRows = await Gig.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: '$category', providerIds: { $addToSet: '$providerId' } } },
  ]);
  const gigProviderIds = [...new Set(gigRows.flatMap((row) => row.providerIds.map(String)))];
  const visibleGigProviders = new Set(
    (
      await User.find({ _id: { $in: gigProviderIds }, ...visibleProviderFields })
        .select('_id')
        .lean()
    ).map((user) => String(user._id)),
  );
  for (const row of gigRows) {
    if (!row._id) {
      continue;
    }
    const set = providerSets.get(row._id) ?? new Set();
    for (const id of row.providerIds.map(String)) {
      if (visibleGigProviders.has(id)) {
        set.add(id);
      }
    }
    providerSets.set(row._id, set);
  }

  const counts = Object.fromEntries([...providerSets].map(([name, set]) => [name, set.size]));

  const categories = await Category.find({ isActive: true })
    .sort({ isSystem: -1, name: 1, _id: 1 })
    .lean();

  return categories
    .map((category) => ({
      id: String(category._id),
      name: category.name,
      slug: category.slug,
      providers: counts[category.name] ?? 0,
    }))
    .sort((a, b) => b.providers - a.providers || a.name.localeCompare(b.name));
};
