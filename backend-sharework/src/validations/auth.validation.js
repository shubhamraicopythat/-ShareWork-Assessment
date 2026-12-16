import { z } from 'zod';
import { PUBLIC_SIGNUP_ROLES, USER_ROLES } from '../constants/roles.js';
import { categoryNameSchema } from './categoryName.js';
import { COMPANY_SIZES, normalizePhone } from './phone.js';
import { newPasswordIssue, PASSWORD_REQUIRED } from './passwordPolicy.js';
import { contactFreeString } from './contact.validation.js';
import { HOURLY_PRICING_CATEGORY, SERVICE_CATEGORIES } from '../constants/gigPackages.js';
import { providerCategoryRequirements } from '../constants/providerRequirements.js';
import {
  TALENT_AVAILABILITY_STATUSES,
  TALENT_EMPLOYMENT_PREFERENCES,
} from '../constants/talent.js';

const normalizeEmail = (email) => String(email).trim().toLowerCase();

const emptyToUndefined = (value) => {
  if (value === '' || value === null || value === undefined) {
    return undefined;
  }
  return value;
};

export const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address.')
  .transform(normalizeEmail);

const newPasswordSchema = z.string().superRefine((value, ctx) => {
  const issue = newPasswordIssue(value);
  if (issue) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue });
  }
});

const loginPasswordSchema = z
  .string()
  .min(1, PASSWORD_REQUIRED)
  .max(128, 'Password is too long.');

/** Only absolute http(s) links are stored on a profile. */
const httpLinkSchema = contactFreeString(
  z
    .string()
    .trim()
    .max(2048)
    .regex(/^https?:\/\/\S+$/i, 'Enter a link starting with http:// or https://'),
);

const certificationSchema = z.object({
  name: contactFreeString(z.string().trim().min(1, 'Certification name is required.').max(120)),
  issuer: contactFreeString(z.string().trim().min(1, 'Who issued it is required.').max(120)),
  year: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit year of the certification.'),
});

const educationSchema = z.object({
  degree: contactFreeString(z.string().trim().min(1, 'Degree is required.').max(120)),
  institution: contactFreeString(z.string().trim().min(1, 'Institution is required.').max(120)),
  year: z.string().trim().regex(/^\d{4}$/, 'Enter the 4-digit year of the qualification.'),
});

const experienceSchema = z.object({
  role: contactFreeString(z.string().trim().min(1, 'Role is required.').max(120)),
  company: contactFreeString(z.string().trim().min(1, 'Company is required.').max(120)),
  period: contactFreeString(z.string().trim().min(1, 'Period is required.').max(60)),
  description: contactFreeString(z.string().trim().min(1, 'Description is required.').max(500)),
});

const resumeSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.literal('application/pdf').optional(),
  dataBase64: z.string().min(1, 'Upload a PDF resume.'),
});

const avatarSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp'], {
    errorMap: () => ({ message: 'Upload a JPG, PNG or WebP picture.' }),
  }),
  dataBase64: z.string().min(1, 'Upload a profile picture.'),
});

const hourlyPricingSchema = z.object({
  enabled: z.boolean(),
  rate: z.number().min(0).max(1000000),
  currency: z.string().trim().max(8).optional(),
});

const signupObjectSchema = z
  .object({
    name: contactFreeString(
      z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters.')
        .max(60, 'Name must be 60 characters or fewer.'),
    ),
    email: emailSchema,
    phone: z.preprocess(emptyToUndefined, z.string().optional()),
    phoneCountry: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .trim()
        .regex(/^[A-Za-z]{2}$/, 'Choose a valid country.')
        .optional(),
    ),
    companySize: z.preprocess(
      emptyToUndefined,
      z.enum(COMPANY_SIZES, { errorMap: () => ({ message: 'Choose a company size.' }) }).optional(),
    ),
    password: newPasswordSchema,
    role: z.enum(PUBLIC_SIGNUP_ROLES),
    skills: z
      .array(
        contactFreeString(
          z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9 .+#\-/()]+$/, 'Skills may contain only letters, numbers, spaces, and common symbols (. + # - / ())'),
        ),
      )
      .max(15)
      .optional(),
    // A provider offers exactly one service category.
    categories: z.array(categoryNameSchema).min(1).max(1).optional(),
    // Providers introduce themselves with a headline and where they are based.
    title: contactFreeString(z.string().trim().min(2).max(80)).optional(),
    location: contactFreeString(z.string().trim().min(2).max(60)).optional(),
    // The rest of the provider profile. Every chosen category decides which of
    // these are required; see providerCategoryRequirements below.
    bio: contactFreeString(z.string().trim().min(1).max(1000)).optional(),
    subCategories: z.array(z.string().trim().min(1).max(30)).max(10).optional(),
    certifications: z.array(certificationSchema).max(10).optional(),
    education: z.array(educationSchema).max(10).optional(),
    experience: z.array(experienceSchema).max(10).optional(),
    portfolioUrl: z.preprocess(emptyToUndefined, httpLinkSchema.optional()),
    githubUrl: z.preprocess(emptyToUndefined, httpLinkSchema.optional()),
    hourlyPricing: z.preprocess(emptyToUndefined, hourlyPricingSchema.optional()),
    projectPricingEnabled: z.boolean().optional(),
    // Range-priced categories let the provider quote their own starting price.
    startingPrice: z.coerce.number().int().min(99).max(1_000_000).optional(),
    yearsOfExperience: z.number().min(0).max(60).optional(),
    employmentPreference: z.enum(TALENT_EMPLOYMENT_PREFERENCES).optional(),
    availabilityStatus: z.enum(TALENT_AVAILABILITY_STATUSES).optional(),
    expectedSalary: z.number().min(0).max(100000000).optional(),
    resume: z.preprocess(emptyToUndefined, resumeSchema.optional()),
    avatar: z.preprocess(emptyToUndefined, avatarSchema.optional()),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'provider' && data.companySize) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['companySize'],
        message: 'Company size applies to customer accounts.',
      });
    }

    const phoneRequired = data.role !== 'provider' && !data.companySize;
    if (phoneRequired && !data.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Phone is required.',
      });
    }

    if (!data.phone) {
      return;
    }

    const normalized = normalizePhone(data.phone, data.phoneCountry);
    if (!normalized.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: normalized.message,
      });
    }
  })
  .transform((data) => {
    const { phoneCountry, phone, ...rest } = data;
    if (!phone) {
      return rest;
    }
    const normalized = normalizePhone(phone, phoneCountry);
    if (!normalized.ok) {
      return rest;
    }
    return { ...rest, phone: normalized.e164 };
  });

// Phase 1 creates the provider user only. Profile answers are validated later.
const providerAccountFields = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }
  if (value.role !== 'provider') {
    return value;
  }
  return {
    name: value.name,
    email: value.email,
    password: value.password,
    role: value.role,
  };
};

export const signupSchema = z.preprocess(providerAccountFields, signupObjectSchema);

const objectIdSchema = z.string().trim().regex(/^[a-f\d]{24}$/i, 'Choose a saved file.');

/**
 * First-time provider profile. Same field rules the signup wizard enforced,
 * including years of experience for every provider and one pricing choice.
 */
export const providerCompletionSchema = z
  .object({
    name: contactFreeString(
      z.string().trim().min(2, 'Name must be at least 2 characters.').max(60, 'Name must be 60 characters or fewer.'),
    ),
    phone: z.string().trim().min(1, 'Phone is required.'),
    phoneCountry: z.preprocess(
      emptyToUndefined,
      z.string().trim().regex(/^[A-Za-z]{2}$/, 'Choose a valid country.').optional(),
    ),
    location: contactFreeString(z.string().trim().min(2).max(60)),
    categories: z.array(categoryNameSchema).length(1, 'Choose a category for your services.'),
    skills: z
      .array(
        contactFreeString(
          z.string().trim().min(1).max(40).regex(/^[A-Za-z0-9 .+#\-/()]+$/, 'Skills may contain only letters, numbers, spaces, and common symbols (. + # - / ())'),
        ),
      )
      .min(1, 'Add at least one skill.')
      .max(15),
    title: contactFreeString(z.string().trim().min(2).max(80)).optional(),
    bio: contactFreeString(z.string().trim().max(1000)).optional(),
    subCategories: z.array(z.string().trim().min(1).max(30)).min(1, 'Pick at least one sub-category.').max(10),
    certifications: z.array(certificationSchema).max(10).optional(),
    education: z.array(educationSchema).max(10).optional(),
    experience: z.array(experienceSchema).max(10).optional(),
    languages: z.array(z.string().trim().max(40)).max(10).optional(),
    // Influencer Marketing profile.
    influencer: z
      .object({
        platforms: z
          .array(
            z.object({
              platform: z.string().trim().max(40).optional(),
              handle: z.string().trim().max(80).optional(),
              followers: z.coerce.number().min(0).max(1_000_000_000).optional(),
            }),
          )
          .max(10)
          .optional(),
        niche: z.array(z.string().trim().max(40)).max(10).optional(),
        pricing: z
          .object({
            post: z.coerce.number().min(0).max(100_000_000).optional(),
            reel: z.coerce.number().min(0).max(100_000_000).optional(),
            story: z.coerce.number().min(0).max(100_000_000).optional(),
            ugc: z.coerce.number().min(0).max(100_000_000).optional(),
            live: z.coerce.number().min(0).max(100_000_000).optional(),
          })
          .optional(),
        barter: z.boolean().optional(),
        barterPreferences: z.string().trim().max(500).optional(),
        engagementRate: z.coerce.number().min(0).max(100).optional(),
        avgReelViews: z.coerce.number().min(0).max(1_000_000_000).optional(),
        brandCollaborations: z.string().trim().max(2000).optional(),
      })
      .optional(),
    // Hire Tech Talent extras.
    aiSkills: z.array(z.string().trim().max(40)).max(15).optional(),
    startupReady: z.boolean().optional(),
    laidOff: z.boolean().optional(),
    currentCompany: z.string().trim().max(120).optional(),
    currentDesignation: z.string().trim().max(120).optional(),
    pastCompanies: z.array(z.string().trim().max(120)).max(15).optional(),
    noticePeriod: z.string().trim().max(60).optional(),
    workMode: z.string().trim().max(30).optional(),
    preferredCities: z.array(z.string().trim().max(60)).max(10).optional(),
    openToRelocate: z.boolean().optional(),
    portfolioUrl: z.preprocess(emptyToUndefined, httpLinkSchema.optional()),
    githubUrl: z.preprocess(emptyToUndefined, httpLinkSchema.optional()),
    hourlyPricing: hourlyPricingSchema,
    projectPricingEnabled: z.boolean(),
    // Range-priced categories let the provider quote their own starting price.
    startingPrice: z.coerce.number().int().min(99).max(1_000_000).optional(),
    // Talent profiles always have it; influencer and other niche flows may not.
    yearsOfExperience: z.number().min(0).max(60).optional(),
    employmentPreference: z.enum(TALENT_EMPLOYMENT_PREFERENCES).optional(),
    availabilityStatus: z.enum(TALENT_AVAILABILITY_STATUSES).optional(),
    expectedSalary: z.number().min(0).max(100000000).optional(),
    avatarFileId: objectIdSchema,
    resumeFileId: z.preprocess(emptyToUndefined, objectIdSchema.optional()),
  })
  .superRefine((data, ctx) => {
    if (!SERVICE_CATEGORIES.includes(data.categories[0])) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categories'],
        message: 'Choose a category for your services.',
      });
    }

    const requirements = providerCategoryRequirements(data.categories);
    if (requirements.isTalent) {
      if (!data.resumeFileId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['resumeFileId'],
          message: 'Upload your resume as a PDF.',
        });
      }
      if (!data.employmentPreference) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['employmentPreference'],
          message: 'Choose an employment preference.',
        });
      }
      if (!data.availabilityStatus) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['availabilityStatus'],
          message: 'Choose your availability.',
        });
      }
      if (!(Number(data.expectedSalary) > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expectedSalary'],
          message: 'Enter your expected monthly salary.',
        });
      }
      if (!Array.isArray(data.experience) || data.experience.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['experience'],
          message: 'Add at least one work experience entry.',
        });
      }
    } else if (data.categories[0] === HOURLY_PRICING_CATEGORY) {
      // Hourly Tech Talent is the only category billed at the provider's rate.
      if (!(Number(data.hourlyPricing?.rate) >= 99)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['hourlyPricing', 'rate'],
          message: 'Enter an hourly rate of at least ₹99.',
        });
      }
    }

    if (requirements.requiresPortfolio && !data.portfolioUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['portfolioUrl'],
        message: 'Add a portfolio link.',
      });
    }
    if (requirements.requiresGithub && !data.githubUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['githubUrl'],
        message: 'Add your GitHub link.',
      });
    }

    const normalized = normalizePhone(data.phone, data.phoneCountry);
    if (!normalized.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: normalized.message,
      });
    }
  })
  .transform((data) => {
    const normalized = normalizePhone(data.phone, data.phoneCountry);
    return {
      ...data,
      phone: normalized.ok ? normalized.e164 : data.phone,
    };
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
  role: z.enum(USER_ROLES).optional(),
});

export const verifyOtpSchema = z.object({
  email: emailSchema,
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const resendOtpSchema = z.object({
  email: emailSchema,
  purpose: z.enum(['verify', 'reset']),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1),
});

const googleCredentialField = z.string().trim().min(1, 'Google credential is required.');

export const googleCredentialSchema = z.object({
  credential: googleCredentialField,
});

export const googleLinkSchema = z
  .object({
    credential: googleCredentialField,
    password: z.string().min(1).max(128).optional(),
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code').optional(),
    sendOtp: z.literal(true).optional(),
  })
  .superRefine((data, ctx) => {
    const modes = [Boolean(data.password), Boolean(data.otp), data.sendOtp === true].filter(Boolean);
    if (modes.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Provide a password, a 6-digit code, or a request to send a code.',
        path: ['password'],
      });
    }
  });

export const resetPasswordSchema = z.object({
  email: emailSchema,
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  newPassword: newPasswordSchema,
});
