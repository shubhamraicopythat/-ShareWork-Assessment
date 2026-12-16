import { z } from 'zod';
import { ONLINE_STATUSES } from '../constants/schemaEnums.js';
import { createGigSchema, updateGigSchema } from './gig.validation.js';
import { createProviderAddonSchema, updateProviderAddonSchema } from './providerAddon.validation.js';
import { providerAvailabilitySchema } from './provider.validation.js';
import { objectIdSchema, updateMeSchema } from './user.validation.js';

const providerProfileChangeSchema = updateMeSchema.omit({ country: true });

const availabilityChangeSchema = z
  .object({
    weeklySchedule: providerAvailabilitySchema.shape.weeklySchedule.optional(),
    vacationMode: providerAvailabilitySchema.shape.vacationMode.optional(),
    onlineStatus: z.enum(ONLINE_STATUSES).optional(),
  })
  .strict();

const gigCreateOpSchema = z
  .object({
    op: z.literal('create'),
    gig: createGigSchema,
    addPortfolioFileIds: z.array(objectIdSchema).max(8).optional(),
  })
  .strict();

const gigUpdateOpSchema = z
  .object({
    op: z.literal('update'),
    gigId: objectIdSchema,
    gig: updateGigSchema.optional(),
    addPortfolioFileIds: z.array(objectIdSchema).max(8).optional(),
    removePortfolioFileIds: z.array(objectIdSchema).max(8).optional(),
  })
  .strict();

const gigDeleteOpSchema = z
  .object({
    op: z.literal('delete'),
    gigId: objectIdSchema,
  })
  .strict();

const addonCreateOpSchema = z
  .object({
    op: z.literal('create'),
    addon: createProviderAddonSchema,
  })
  .strict();

const addonUpdateOpSchema = z
  .object({
    op: z.literal('update'),
    addonId: objectIdSchema,
    addon: updateProviderAddonSchema,
  })
  .strict();

const addonArchiveOpSchema = z
  .object({
    op: z.literal('archive'),
    addonId: objectIdSchema,
  })
  .strict();

const providerChangeShape = {
  profile: providerProfileChangeSchema.optional(),
  availability: availabilityChangeSchema.optional(),
  gigs: z.array(z.union([gigCreateOpSchema, gigUpdateOpSchema, gigDeleteOpSchema])).max(10).optional(),
  addons: z.array(z.union([addonCreateOpSchema, addonUpdateOpSchema, addonArchiveOpSchema])).max(20).optional(),
};

const refineProviderChange = (data, ctx) => {
    const profileKeys = data.profile ? Object.keys(data.profile) : [];
    const availabilityKeys = data.availability ? Object.keys(data.availability) : [];
    const hasChange =
      profileKeys.length > 0 ||
      availabilityKeys.length > 0 ||
      (data.gigs?.length ?? 0) > 0 ||
      (data.addons?.length ?? 0) > 0;

    if (!hasChange) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Describe at least one change.',
      });
    }

    const gigIds = new Set();
    for (const op of data.gigs ?? []) {
      if (op.op === 'create') continue;
      if (gigIds.has(op.gigId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gigs'],
          message: 'Each gig can appear once in a request.',
        });
      }
      gigIds.add(op.gigId);
      if (op.op === 'update') {
        const fields = op.gig ? Object.keys(op.gig) : [];
        const files = (op.addPortfolioFileIds?.length ?? 0) + (op.removePortfolioFileIds?.length ?? 0);
        if (fields.length === 0 && files === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['gigs'],
            message: 'A gig update needs at least one field or file change.',
          });
        }
      }
    }

    const addonIds = new Set();
    for (const op of data.addons ?? []) {
      if (op.op === 'create') continue;
      if (addonIds.has(op.addonId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['addons'],
          message: 'Each add-on can appear once in a request.',
        });
      }
      addonIds.add(op.addonId);
    }
};

export const providerChangePayloadSchema = z.object(providerChangeShape).strict().superRefine(refineProviderChange);

export const providerChangeResubmitSchema = z
  .object({
    ...providerChangeShape,
    generation: z.coerce.number().int().min(1),
  })
  .strict()
  .superRefine(refineProviderChange);

export const providerChangeDecisionSchema = z
  .object({
    generation: z.coerce.number().int().min(1),
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export const providerChangeApproveSchema = z
  .object({
    generation: z.coerce.number().int().min(1),
  })
  .strict();

const emptyToUndefined = (value) => (value === '' || value === undefined ? undefined : value);

export const listProviderChangeQuerySchema = z
  .object({
    status: z.preprocess(
      emptyToUndefined,
      z.enum(['pending', 'changes_requested', 'approved', 'rejected']).optional(),
    ),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();
