import { z } from 'zod';
import {
  GIG_PACKAGE_COUNT,
  GIG_PACKAGE_NAMES,
  packagesForCategory,
} from '../constants/gigPackages.js';
import { categoryNameSchema } from './categoryName.js';
import { contactFreeString } from './contact.validation.js';

const packageItemSchema = z
  .object({
    name: z.enum(GIG_PACKAGE_NAMES),
    description: contactFreeString(z.string().trim().min(10).max(500)),
    fixedPrice: z.coerce.number(),
    deliveryDays: z.coerce.number().int().min(1).max(90),
    revisions: z.coerce.number().int().min(0).max(20),
    features: z.array(contactFreeString(z.string().trim().min(1))).min(1),
  })
  .strict();

export const packagesSchema = z
  .array(packageItemSchema)
  .length(GIG_PACKAGE_COUNT)
  .superRefine((packages, ctx) => {
    packages.forEach((item, index) => {
      if (item.name !== GIG_PACKAGE_NAMES[index]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, 'name'],
          message: 'Package must be Fixed price only',
        });
      }
    });
  });

/** Package price follows the gig category: Fixed price = base. */
const validatePackagePrices = (packages, category, ctx) => {
  if (!packages || !category) {
    return;
  }

  const tiers = packagesForCategory(category);
  packages.forEach((item, index) => {
    if (tiers[item.name] !== item.fixedPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packages', index, 'fixedPrice'],
        message: `Package ${item.name} must cost ${tiers[item.name]} for ${category}`,
      });
    }
  });
};

const faqSchema = z
  .object({
    question: contactFreeString(z.string().trim().min(1)),
    answer: contactFreeString(z.string().trim().min(1)),
  })
  .strict();

export const createGigSchema = z
  .object({
    title: contactFreeString(z.string().trim().min(10).max(120)),
    category: categoryNameSchema,
    description: contactFreeString(z.string().trim().min(100).max(3000)),
    packages: packagesSchema,
    faqs: z.array(faqSchema).optional(),
    requirements: contactFreeString(z.string().trim().max(1000)).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    validatePackagePrices(data.packages, data.category, ctx);
  });

export const updateGigSchema = z
  .object({
    title: contactFreeString(z.string().trim().min(10).max(120)).optional(),
    category: categoryNameSchema.optional(),
    description: contactFreeString(z.string().trim().min(100).max(3000)).optional(),
    packages: packagesSchema.optional(),
    faqs: z.array(faqSchema).optional(),
    requirements: contactFreeString(z.string().trim().max(1000)).optional(),
    isActive: z
      .union([z.boolean(), z.enum(['true', 'false'])])
      .transform((value) => value === true || value === 'true')
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    validatePackagePrices(data.packages, data.category, ctx);
  });
