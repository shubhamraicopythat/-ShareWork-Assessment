import { z } from 'zod';
import { objectIdSchema } from './user.validation.js';

export const createOrderSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const releaseEscrowSchema = z
  .object({
    projectId: objectIdSchema,
  })
  .strict();

export const verifyCheckoutSchema = z
  .object({
    projectId: objectIdSchema,
    razorpayPaymentId: z.string().trim().min(1).max(50).optional(),
    razorpayOrderId: z.string().trim().min(1).max(50).optional(),
    razorpaySignature: z.string().trim().min(1).max(256).optional(),
  })
  .strict();
