import { z } from 'zod';
import { ALL_PACKAGE_PRICES } from '../constants/gigPackages.js';
import { objectIdSchema } from './user.validation.js';
import { contactFreeString } from './contact.validation.js';

export const createConversationSchema = z
  .object({
    providerId: objectIdSchema,
    gigId: objectIdSchema.optional(),
  })
  .strict();

export const sendMessageSchema = z
  .object({
    type: z.enum(['text', 'file']).default('text'),
    content: z.string().trim().min(1).max(5000),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (body.type === 'file' && !body.content) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['content'],
        message: 'File messages require a caption or filename',
      });
    }
  });

export const createAgreementSchema = z
  .object({
    title: contactFreeString(z.string().trim().min(5).max(100)),
    scope: contactFreeString(z.string().trim().min(20).max(2000)),
    deliverables: z.array(contactFreeString(z.string().trim().min(1))).min(1),
    fixedPrice: z.coerce.number().refine((value) => ALL_PACKAGE_PRICES.includes(value), {
      message: 'fixedPrice must be a category fixed price',
    }),
    timelineDays: z.coerce.number().int().min(1).max(90),
    revisions: z.coerce.number().int().min(0).max(10),
    // Optional: the agreement form does not collect terms, so a missing value
    // means "no extra terms" rather than a validation error.
    terms: contactFreeString(z.string().trim().max(1000)).optional().default(''),
  })
  .strict();

export const rejectAgreementSchema = z
  .object({
    reason: contactFreeString(z.string().trim().min(1).max(500)),
  })
  .strict();

/** Catalog add-on (addonId) or customer-proposed add-on (name + price). Not both. */
export const createAgreementAddonSchema = z
  .object({
    addonId: objectIdSchema.optional(),
    name: contactFreeString(z.string().trim().min(2).max(60)).optional(),
    description: contactFreeString(z.string().trim().max(300)).optional(),
    price: z.coerce.number().min(0).max(1_000_000).optional(),
    quantity: z.coerce.number().int().min(1).max(50).default(1),
    note: contactFreeString(z.string().trim().max(300)).optional(),
  })
  .strict()
  .superRefine((body, ctx) => {
    if (!body.addonId && (!body.name || body.price === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'Send addonId, or a custom add-on name and price',
      });
    }
    if (body.addonId && (body.name !== undefined || body.price !== undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['addonId'],
        message: 'Custom name/price cannot be combined with addonId',
      });
    }
  });

export const decideAgreementAddonSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    note: contactFreeString(z.string().trim().max(300)).optional(),
  })
  .strict();

export const conversationIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const listMessagesQuerySchema = z
  .object({
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
    limit: z.preprocess(
      (value) => (value === '' || value === undefined ? 50 : value),
      z.coerce.number().int().min(1).max(100),
    ),
    agreementId: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : value),
      z.string().trim().optional(),
    ),
    before: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : value),
      z.string().trim().optional(),
    ),
  })
  .strict();

export const agreementParamsSchema = z
  .object({
    id: objectIdSchema,
    agreementId: objectIdSchema,
  })
  .strict();

export const agreementAddonParamsSchema = z
  .object({
    id: objectIdSchema,
    agreementId: objectIdSchema,
    addonRequestId: objectIdSchema,
  })
  .strict();

export const listAdminConversationsQuerySchema = z
  .object({
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
    limit: z.preprocess(
      (value) => (value === '' || value === undefined ? 20 : value),
      z.coerce.number().int().min(1).max(50),
    ),
    q: z.preprocess(
      (value) => (value === '' || value === undefined ? undefined : value),
      z.string().trim().min(1).max(80).optional(),
    ),
  })
  .strict();
