import { z } from 'zod';
import { ONLINE_STATUSES } from '../constants/schemaEnums.js';
import {
  TALENT_AVAILABILITY_STATUSES,
  TALENT_EMPLOYMENT_PREFERENCES,
} from '../constants/talent.js';
import { categoryNameSchema } from './categoryName.js';

const emptyToUndefined = (value) => (value === '' || value === undefined ? undefined : value);

export const discoverQuerySchema = z
  .object({
    /** "hourly" narrows discovery to providers who enabled hourly hiring. */
    engagement: z.preprocess(
      emptyToUndefined,
      z.enum(/** @type {[string, ...string[]]} */ (['hourly'])).optional(),
    ),
    category: z.preprocess(emptyToUndefined, categoryNameSchema.optional()),
    subcategory: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(40).optional()),
    budgetMin: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
    budgetMax: z.preprocess(emptyToUndefined, z.coerce.number().min(0).optional()),
    rating: z.preprocess(emptyToUndefined, z.coerce.number().min(0).max(5).optional()),
    online: z.preprocess(emptyToUndefined, z.enum(/** @type {[string, ...string[]]} */ ([...ONLINE_STATUSES])).optional()),
    search: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    // Talent-directory filters. They are harmless for service searches too.
    minExperience: z.preprocess(emptyToUndefined, z.coerce.number().int().min(0).max(60).optional()),
    location: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(60).optional()),
    employment: z.preprocess(
      emptyToUndefined,
      z.enum(/** @type {[string, ...string[]]} */ ([...TALENT_EMPLOYMENT_PREFERENCES])).optional(),
    ),
    availability: z.preprocess(
      emptyToUndefined,
      z.enum(/** @type {[string, ...string[]]} */ ([...TALENT_AVAILABILITY_STATUSES])).optional(),
    ),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict()
  .refine(
    (query) =>
      query.budgetMin === undefined ||
      query.budgetMax === undefined ||
      query.budgetMin <= query.budgetMax,
    { message: 'budgetMin cannot be greater than budgetMax', path: ['budgetMin'] },
  );
