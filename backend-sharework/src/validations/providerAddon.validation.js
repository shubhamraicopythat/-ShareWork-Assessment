import { z } from 'zod';
import { ADDON_PRICE_UNITS } from '../constants/addonCatalog.js';
import { categoryNameSchema } from './categoryName.js';
import { contactFreeString } from './contact.validation.js';

const description = contactFreeString(z.string().trim().max(300)).optional();
const priceUnit = z.enum(ADDON_PRICE_UNITS).optional();

export const createProviderAddonSchema = z
  .object({
    category: categoryNameSchema,
    name: contactFreeString(z.string().trim().min(2).max(60)).optional(),
    description,
    price: z.coerce.number().min(0).max(1_000_000),
    priceUnit,
  })
  .strict();

export const updateProviderAddonSchema = z
  .object({
    category: categoryNameSchema.optional(),
    name: contactFreeString(z.string().trim().min(2).max(60)),
    description,
    price: z.coerce.number().min(0).max(1_000_000).optional(),
    priceUnit,
    isActive: z.boolean().optional(),
  })
  .strict();

export const providerCatalogToggleSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const providerCatalogParamsSchema = z
  .object({
    catalogId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid add-on id'),
  })
  .strict();
