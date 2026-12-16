import { z } from 'zod';

const text = (max) => z.string().trim().max(max);

const entry = z
  .object({
    name: text(120).optional(),
    issuer: text(120).optional(),
    year: text(4).optional(),
    degree: text(120).optional(),
    institution: text(120).optional(),
    role: text(120).optional(),
    company: text(120).optional(),
    period: text(60).optional(),
    description: text(500).optional(),
  })
  .strict();

const fileId = z.string().trim().regex(/^[a-f\d]{24}$/i, 'Choose a saved file.');

export const ONBOARDING_SECTIONS = Object.freeze([
  'service',
  'profile',
  'credentials',
  'pricing',
  // Niche flows (influencers, talent) have their own extra steps.
  'performance',
  'resume',
]);

export const providerDraftSchema = z
  .object({
    section: z.enum(ONBOARDING_SECTIONS).optional(),
    name: text(60).optional(),
    phone: text(32).optional(),
    phoneCountry: text(2).optional(),
    location: text(60).optional(),
    categories: z.array(text(40)).max(1).optional(),
    subCategories: z.array(text(30)).max(10).optional(),
    title: text(80).optional(),
    bio: text(1000).optional(),
    skills: z.array(text(40)).max(15).optional(),
    yearsOfExperience: z.union([z.number().min(0).max(60), z.null()]).optional(),
    portfolioUrl: text(2048).optional(),
    githubUrl: text(2048).optional(),
    certifications: z.array(entry).max(10).optional(),
    education: z.array(entry).max(10).optional(),
    experience: z.array(entry).max(10).optional(),
    hourlyEnabled: z.boolean().optional(),
    hourlyRate: z.union([z.number().min(0).max(1000000), z.null()]).optional(),
    projectEnabled: z.boolean().optional(),
    // Range-priced categories let the provider quote their own starting price.
    startingPrice: z.union([z.coerce.number().int().min(99).max(1_000_000), z.null()]).optional(),
    employmentPreference: text(40).optional(),
    availabilityStatus: text(40).optional(),
    expectedSalary: z.union([z.number().min(0).max(100000000), z.null()]).optional(),
    languages: z.array(text(40)).max(10).optional(),
    aiSkills: z.array(text(40)).max(15).optional(),
    startupReady: z.boolean().optional(),
    laidOff: z.boolean().optional(),
    currentCompany: text(120).optional(),
    currentDesignation: text(120).optional(),
    pastCompanies: z.array(text(120)).max(15).optional(),
    noticePeriod: text(60).optional(),
    workMode: text(30).optional(),
    preferredCities: z.array(text(60)).max(10).optional(),
    openToRelocate: z.boolean().optional(),
    influencer: z
      .object({
        platforms: z
          .array(
            z.object({
              platform: text(40).optional(),
              handle: text(80).optional(),
              followers: z.coerce.number().min(0).max(1000000000).optional(),
            }),
          )
          .max(10)
          .optional(),
        niche: z.array(text(40)).max(10).optional(),
        pricing: z
          .object({
            post: z.coerce.number().min(0).max(100000000).optional(),
            reel: z.coerce.number().min(0).max(100000000).optional(),
            story: z.coerce.number().min(0).max(100000000).optional(),
            ugc: z.coerce.number().min(0).max(100000000).optional(),
            live: z.coerce.number().min(0).max(100000000).optional(),
          })
          .optional(),
        barter: z.boolean().optional(),
        barterPreferences: text(500).optional(),
        engagementRate: z.coerce.number().min(0).max(100).optional(),
        avgReelViews: z.coerce.number().min(0).max(1000000000).optional(),
        brandCollaborations: text(2000).optional(),
      })
      .optional(),
    avatarFileId: z.union([fileId, z.null()]).optional(),
    resumeFileId: z.union([fileId, z.null()]).optional(),
  })
  .strict();

export const DRAFT_PAYLOAD_LIMIT = 64 * 1024;
