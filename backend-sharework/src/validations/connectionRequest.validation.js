import { z } from 'zod';
import { CONNECTION_REQUEST_STATUSES } from '../models/ConnectionRequest.js';
import { objectIdSchema } from './user.validation.js';

const emptyToUndefined = (value) => (value === '' || value === undefined ? undefined : value);

export const createConnectionRequestSchema = z
  .object({
    providerId: objectIdSchema,
    gigId: objectIdSchema.optional(),
  })
  .strict();

export const listConnectionRequestsQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(CONNECTION_REQUEST_STATUSES).optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    from: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    to: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict()
  .superRefine((query, ctx) => {
    if (query.from && query.to && query.from > query.to) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'from must be before to',
      });
    }
  });

export const updateConnectionRequestStatusSchema = z
  .object({
    status: z.enum(CONNECTION_REQUEST_STATUSES),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();
