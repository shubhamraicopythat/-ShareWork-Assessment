import { env } from '../config/env.js';
import { LANDING_POPULAR_LIMIT } from '../constants/landing.js';
import { visibleProviderUserFields } from '../constants/providerApproval.js';
import Category from '../models/Category.js';
import Gig from '../models/Gig.js';
import ProviderProfile from '../models/ProviderProfile.js';
import { toPublicFileRef } from './file.service.js';
import { ensureDefaultCategories, publicGigCountsByName, toSafeCategory } from './category.service.js';

const LANDING_CACHE_TTL_MS = env.NODE_ENV === 'test' ? 0 : 30_000;
let landingCache = { expiresAt: 0, value: null };

const visibleProviderUserMatch = visibleProviderUserFields;

const providerUserLookup = [
  {
    $lookup: {
      from: 'users',
      localField: 'userId',
      foreignField: '_id',
      as: 'user',
    },
  },
  { $unwind: '$user' },
  { $match: visibleProviderUserMatch },
];

/**
 * Count UNIQUE visible providers per category name.
 * Visibility matches discover: provider, not banned, and not explicitly pending or rejected.
 */
const providerStatsByCategory = async () => {
  const rows = await ProviderProfile.aggregate([
    { $match: { categories: { $exists: true, $ne: [] } } },
    { $unwind: '$categories' },
    ...providerUserLookup,
    { $unwind: { path: '$skills', preserveNullAndEmptyArrays: true } },
    {
      $group: {
        _id: '$categories',
        providerIds: { $addToSet: '$userId' },
        skills: { $addToSet: '$skills' },
      },
    },
  ]);

  const providers = {};
  const subtitles = {};

  for (const row of rows) {
    const name = row._id;
    if (!name) continue;
    providers[name] = Array.isArray(row.providerIds) ? row.providerIds.length : 0;

    const topSkills = (row.skills ?? [])
      .map((skill) => String(skill ?? '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 3);

    subtitles[name] = topSkills.join(' • ');
  }

  return { providers, subtitles };
};

const startingPriceFromPackages = (packages) => {
  if (!Array.isArray(packages) || packages.length === 0) {
    return null;
  }
  const prices = packages
    .map((item) => Number(item?.fixedPrice))
    .filter((value) => Number.isFinite(value) && value >= 0);
  if (prices.length === 0) {
    return null;
  }
  return Math.min(...prices);
};

const toLandingCategory = (category, gigCounts, providerCounts, subtitles) => ({
  ...toSafeCategory(category, gigCounts),
  providers: providerCounts[category.name] ?? 0,
  subtitle: subtitles[category.name] || '',
});

/**
 * Build a landing card for one unique provider + their featured active gig.
 * Featured gig = newest active gig (same sort as public profile / listProviderGigs).
 */
const toLandingPopularService = (row) => {
  const profile = row.profile ?? {};
  const user = row.user ?? {};
  const gig = row.featuredGig ?? null;
  const skills = Array.isArray(profile.skills) ? profile.skills.filter(Boolean) : [];
  const tags = skills.slice(0, 2);
  if (tags.length === 0 && gig?.category) {
    tags.push(gig.category);
  } else if (tags.length === 0 && Array.isArray(profile.categories) && profile.categories[0]) {
    tags.push(profile.categories[0]);
  }

  const cover = (gig?.portfolioImages ?? []).map(toPublicFileRef).find(Boolean) ?? null;
  const packageStartingPrice = startingPriceFromPackages(gig?.packages);
  const startingPrice =
    packageStartingPrice ??
    (Number.isFinite(Number(profile.startingPrice)) ? Number(profile.startingPrice) : null);

  const rating = Number.isFinite(Number(profile.rating)) ? Number(profile.rating) : 0;
  const reviewsCount = Number.isFinite(Number(profile.reviewsCount))
    ? Number(profile.reviewsCount)
    : 0;

  return {
    id: String(gig._id),
    providerId: String(user._id),
    title: gig.title,
    category: gig.category,
    description: gig.description ?? '',
    provider: {
      id: String(user._id),
      name: user.name ?? '',
      avatar: user.avatar ?? '',
    },
    rating,
    reviewsCount,
    startingPrice,
    tags,
    coverImage: cover,
    orders: gig.orders ?? 0,
    views: gig.views ?? 0,
  };
};

/**
 * Top N UNIQUE popular providers for landing.
 * Popularity: discover ranking (profile.rating desc, _id asc).
 * Featured gig: newest active gig per provider.
 *
 * Implementation groups active gigs by provider first (avoids looking up
 * gigs for every provider in the platform), then joins profile/user and ranks.
 */
const listPopularServices = async (limit = LANDING_POPULAR_LIMIT) => {
  const rows = await Gig.aggregate([
    { $match: { isActive: true } },
    { $sort: { createdAt: -1, _id: -1 } },
    {
      $group: {
        _id: '$providerId',
        featuredGig: { $first: '$$ROOT' },
      },
    },
    {
      $lookup: {
        from: 'users',
        localField: '_id',
        foreignField: '_id',
        as: 'user',
      },
    },
    { $unwind: '$user' },
    { $match: visibleProviderUserMatch },
    {
      $lookup: {
        from: 'providerprofiles',
        localField: '_id',
        foreignField: 'userId',
        as: 'profile',
      },
    },
    { $unwind: { path: '$profile', preserveNullAndEmptyArrays: true } },
    {
      $addFields: {
        popularityRating: { $ifNull: ['$profile.rating', 0] },
      },
    },
    { $sort: { popularityRating: -1, _id: 1 } },
    { $limit: limit },
  ]);

  return rows.map(toLandingPopularService);
};

const buildLandingPage = async () => {
  await ensureDefaultCategories();

  // Public landing mirrors GET /api/categories: active categories only.
  const [categories, gigCounts, providerStats, popularServices] = await Promise.all([
    Category.find({ isActive: true }).sort({ isSystem: -1, name: 1, _id: 1 }).lean(),
    publicGigCountsByName(),
    providerStatsByCategory(),
    listPopularServices(LANDING_POPULAR_LIMIT),
  ]);

  return {
    categories: categories.map((item) =>
      toLandingCategory(item, gigCounts, providerStats.providers, providerStats.subtitles),
    ),
    popularServices,
  };
};

export const getLandingPage = async () => {
  const now = Date.now();
  if (landingCache.value && landingCache.expiresAt > now) {
    return { data: landingCache.value, cache: 'HIT' };
  }

  const value = await buildLandingPage();
  landingCache = { value, expiresAt: now + LANDING_CACHE_TTL_MS };
  return { data: value, cache: 'MISS' };
};

/** Test helper — clears short-lived landing cache. */
export const clearLandingCache = () => {
  landingCache = { expiresAt: 0, value: null };
};

/** Test helper — plants a cache entry so approval and rejection can prove invalidation. */
export const primeLandingCacheForTests = (value, ttlMs = 60_000) => {
  if (env.NODE_ENV !== 'test') {
    throw new Error('Landing cache priming is only available in tests');
  }
  landingCache = { value, expiresAt: Date.now() + ttlMs };
};
