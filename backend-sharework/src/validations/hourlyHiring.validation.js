import { z } from 'zod';
import { HOURLY_HIRING_STATUSES, HOURLY_TIME_ENTRY_STATUSES } from '../constants/schemaEnums.js';
import { objectIdSchema } from './user.validation.js';
import { contactFreeString } from './contact.validation.js';

/** Customer starts an hourly engagement from a provider's public hourly rate. */
export const createHourlyHiringSchema = z
  .object({
    providerId: objectIdSchema,
    workDescription: contactFreeString(z.string().trim().min(20).max(3000)),
    estimatedHours: z.coerce.number().min(2).max(1000),
    expectedDuration: contactFreeString(z.string().trim().min(2).max(60)),
    conversationId: objectIdSchema.optional(),
  })
  .strict();

export const updateHourlyHiringStatusSchema = z
  .object({
    status: z.enum(
      /** @type {[string, ...string[]]} */ (
        HOURLY_HIRING_STATUSES.filter((status) => status !== 'pending')
      ),
    ),
  })
  .strict();

export const createHourlyTimeEntrySchema = z
  .object({
    hours: z.coerce.number().min(0.25).max(24),
    note: contactFreeString(z.string().trim().max(300)).optional(),
    workedOn: z.coerce.date().optional(),
  })
  .strict();

export const decideHourlyTimeEntrySchema = z
  .object({
    status: z.enum(
      /** @type {[string, ...string[]]} */ (
        HOURLY_TIME_ENTRY_STATUSES.filter((status) => status !== 'pending')
      ),
    ),
  })
  .strict();

export const hourlyHiringIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const hourlyTimeEntryParamsSchema = z
  .object({
    id: objectIdSchema,
    entryId: objectIdSchema,
  })
  .strict();
