import { z } from 'zod';
import { ADDON_PRICE_UNITS } from '../constants/addonCatalog.js';
import {
  DISPUTE_STATUSES,
  LEAKAGE_ACTIONS,
  LEAKAGE_DETECTED_TYPES,
  PROJECT_STATUSES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from '../constants/schemaEnums.js';
import { objectIdSchema } from './user.validation.js';

const emptyToUndefined = (value) => (value === '' || value === undefined ? undefined : value);

const booleanQuery = z.preprocess((value) => {
  if (value === '' || value === undefined) return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}, z.boolean().optional());

export const adminIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const listAdminUsersQuerySchema = z
  .object({
    role: z.preprocess(emptyToUndefined, z.enum(['customer', 'provider']).optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    isBanned: booleanQuery,
    approval: z.preprocess(
      emptyToUndefined,
      z.enum(['pending', 'approved', 'rejected', 'legacy']).optional(),
    ),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const listAdminDisputesQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(DISPUTE_STATUSES).optional()),
  })
  .strict();

export const updateAdminSettingsSchema = z
  .object({
    feePercent: z.coerce.number().min(0).max(100).optional(),
    gstPercent: z.coerce.number().min(0).max(100).optional(),
    maintenance: z.boolean().optional(),
  })
  .strict();

export const listAdminProjectsQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(PROJECT_STATUSES).optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).optional()),
  })
  .strict();

export const listAdminTransactionsQuerySchema = z
  .object({
    type: z.preprocess(emptyToUndefined, z.enum(TRANSACTION_TYPES).optional()),
    status: z.preprocess(emptyToUndefined, z.enum(TRANSACTION_STATUSES).optional()),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const listAdminWithdrawalsQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(TRANSACTION_STATUSES).optional()),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const listLeakageLogsQuerySchema = z
  .object({
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    detectedType: z.preprocess(emptyToUndefined, z.enum(LEAKAGE_DETECTED_TYPES).optional()),
    action: z.preprocess(emptyToUndefined, z.enum(LEAKAGE_ACTIONS).optional()),
    from: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    to: z.preprocess(emptyToUndefined, z.coerce.date().optional()),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const listAdminAuditQuerySchema = z
  .object({
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const resolveDisputeSchema = z
  .object({
    resolution: z.string().trim().min(1).max(2000),
    refund: z.boolean().optional(),
    split: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.split === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['split'],
        message: 'Split refunds are not available',
      });
    }
  });

export const createAddonCatalogSchema = z
  .object({
    category: z.string().trim().min(1).max(40),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(300).optional(),
    price: z.coerce.number().min(0).max(1_000_000),
    priceUnit: z.enum(ADDON_PRICE_UNITS).optional(),
  })
  .strict();

export const updateAddonCatalogSchema = z
  .object({
    category: z.string().trim().min(1).max(40).optional(),
    name: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().max(300).optional(),
    price: z.coerce.number().min(0).max(1_000_000).optional(),
    priceUnit: z.enum(ADDON_PRICE_UNITS).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Describe at least one change.',
  });

export const listAddonCatalogQuerySchema = z
  .object({
    category: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(40).optional()),
  })
  .strict();

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(40),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(40).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => data.name !== undefined || data.isActive !== undefined, {
    message: 'No category fields to update',
  });

export const listModerationIncidentsQuerySchema = z
  .object({
    status: z.preprocess(
      emptyToUndefined,
      z.enum(['open', 'pending_sanctions', 'resolved', 'exception']).optional(),
    ),
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const moderationOverrideSchema = z
  .object({
    userId: objectIdSchema,
    action: z.enum(['restore', 'keep', 'permanent']),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const reopenConversationSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

export const rejectProviderSchema = z
  .object({
    reason: z.string().trim().min(1).max(500),
  })
  .strict();

export const providerMessageSchema = z
  .object({
    message: z.string().trim().min(3).max(1000),
  })
  .strict();

export const banUserSchema = z
  .object({
    isBanned: z.boolean(),
    reason: z.string().trim().min(1).max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.isBanned && !data.reason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Reason is required when banning',
      });
    }
  });

export const deleteUserSchema = z
  .object({
    force: z.boolean().optional(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict()
  .default({});

export const listPaymentReviewsQuerySchema = z
  .object({
    page: z.preprocess(
      (value) => (value === '' || value === undefined ? 1 : value),
      z.coerce.number().int().min(1),
    ),
  })
  .strict();

export const paymentReviewOrderParamSchema = z
  .object({
    orderId: z.string().trim().regex(/^[A-Za-z0-9]{3,45}$/),
  })
  .strict();

export const reconcilePaymentOrderSchema = z.object({}).strict();

export const reconcileRefundSchema = z
  .object({
    refundId: z.string().trim().regex(/^[A-Za-z0-9_-]{3,40}$/).optional(),
  })
  .strict();

export const replaceFailedRefundSchema = z
  .object({
    kind: z.enum(['full', 'split']),
  })
  .strict();
