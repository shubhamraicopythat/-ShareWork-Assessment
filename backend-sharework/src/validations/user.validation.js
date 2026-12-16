import { z } from 'zod';
import {
  TALENT_AVAILABILITY_STATUSES,
  TALENT_EMPLOYMENT_PREFERENCES,
} from '../constants/talent.js';
import { categoryNameSchema } from './categoryName.js';
import { contactFreeString, contactFreeUrl, contactIssue } from './contact.validation.js';

export const objectIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid identifier');

export const idParamSchema = z.object({
  id: objectIdSchema,
});

/** A stable key for one status notice, e.g. `profile-approved-<userId>`. */
export const dismissNoticeSchema = z
  .object({
    key: z.string().trim().min(1).max(120),
  })
  .strict();

const certificationEntrySchema = z
  .object({
    name: contactFreeString(z.string().trim().min(1).max(120)),
    issuer: contactFreeString(z.string().trim().max(120)).optional(),
    year: z.string().trim().max(4).optional(),
  })
  .strict();

const educationEntrySchema = z
  .object({
    degree: contactFreeString(z.string().trim().min(1).max(120)),
    institution: contactFreeString(z.string().trim().max(120)).optional(),
    year: z.string().trim().max(4).optional(),
  })
  .strict();

const experienceEntrySchema = z
  .object({
    role: contactFreeString(z.string().trim().min(1).max(120)),
    company: contactFreeString(z.string().trim().max(120)).optional(),
    period: contactFreeString(z.string().trim().max(60)).optional(),
    description: contactFreeString(z.string().trim().max(500)).optional(),
  })
  .strict();

const optionalTalentUrl = z
  .union([z.literal(''), z.string().trim().url().max(2048)])
  .optional();

/** Provider engagement pricing. The platform settles in INR only. */
export const hourlyPricingSchema = z
  .object({
    enabled: z.boolean(),
    rate: z.coerce.number().min(0).max(1_000_000).optional(),
    currency: z.literal('INR').optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.enabled && !(Number(value.rate) >= 99)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rate'],
        message: 'Enable hourly hiring with a rate of at least 99',
      });
    }
  });

export const updateMeSchema = z
  .object({
    name: contactFreeString(z.string().trim().min(2).max(60)).optional(),
    avatar: z.string().trim().max(2048).optional(),
    title: contactFreeString(z.string().trim().min(2).max(80)).optional(),
    location: contactFreeString(z.string().trim().max(60)).optional(),
    bio: contactFreeString(z.string().trim().max(1000)).optional(),
    country: z.string().trim().min(2).max(56).optional(),
    skills: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(40)
          .regex(/^[A-Za-z0-9 .+#\-/()]+$/, 'Skills may contain only letters, numbers, spaces, and common symbols (. + # - / ())')
          .superRefine((value, ctx) => contactIssue(value, ctx)),
      )
      .max(20)
      .optional(),
    categories: z.array(categoryNameSchema).min(1).max(5).optional(),
    subCategories: z.array(contactFreeString(z.string().trim().min(1).max(30))).max(10).optional(),
    certifications: z.array(certificationEntrySchema).max(10).optional(),
    education: z.array(educationEntrySchema).max(10).optional(),
    experience: z.array(experienceEntrySchema).max(10).optional(),
    hourlyPricing: hourlyPricingSchema.optional(),
    projectPricingEnabled: z.boolean().optional(),
    // Range-priced categories let the provider quote their own starting price.
    startingPrice: z.coerce.number().int().min(99).max(1_000_000).optional(),
    // Talent profile fields. Service providers simply never send these.
    yearsOfExperience: z.coerce.number().int().min(0).max(60).optional(),
    employmentPreference: z
      .enum(/** @type {[string, ...string[]]} */ ([...TALENT_EMPLOYMENT_PREFERENCES]))
      .optional(),
    availabilityStatus: z
      .enum(/** @type {[string, ...string[]]} */ ([...TALENT_AVAILABILITY_STATUSES]))
      .optional(),
    expectedSalary: z.coerce.number().min(0).max(100_000_000).optional(),
    portfolioUrl: contactFreeUrl(optionalTalentUrl),
    githubUrl: contactFreeUrl(optionalTalentUrl),
  })
  .strict();
