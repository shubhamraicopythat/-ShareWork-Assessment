import { z } from 'zod';
import { GALLERY_PROJECT_STATUSES } from '../constants/schemaEnums.js';
import { objectIdSchema } from './user.validation.js';
import { contactFreeString, contactFreeUrl } from './contact.validation.js';

const emptyToUndefined = (value) => (value === '' || value === undefined ? undefined : value);

const booleanQuery = z.preprocess((value) => {
  if (value === '' || value === undefined) return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
}, z.boolean().optional());

const pageQuery = z.preprocess(
  (value) => (value === '' || value === undefined ? 1 : value),
  z.coerce.number().int().min(1),
);

const limitQuery = (fallback, max) =>
  z.preprocess(
    (value) => (value === '' || value === undefined ? fallback : value),
    z.coerce.number().int().min(1).max(max),
  );

/**
 * Gallery links are rendered in an iframe and as a new-tab link. Only absolute
 * http(s) URLs are accepted so javascript:, data:, file: and similar schemes
 * can never reach the browser as a project link.
 */
export const galleryLiveUrlSchema = contactFreeUrl(
  z
    .string()
    .trim()
    .min(1, 'Live website URL is required')
    .max(2048, 'Live website URL is too long')
    .refine((value) => {
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
        return Boolean(parsed.hostname) && !parsed.username && !parsed.password;
      } catch {
        return false;
      }
    }, 'Enter a valid http:// or https:// website URL without credentials'),
);

const galleryCategorySchema = z.array(z.string().trim().min(1).max(40)).min(1).max(5).refine(
  (value) => new Set(value).size === value.length,
  'Category values must be unique',
);

const galleryProviderIdSchema = z.preprocess(emptyToUndefined, objectIdSchema);

const galleryThumbnailFileIdSchema = z.preprocess(
  emptyToUndefined,
  objectIdSchema.nullable().optional(),
);

export const galleryProjectIdParamSchema = z
  .object({
    id: objectIdSchema,
  })
  .strict();

export const galleryListQuerySchema = z
  .object({
    category: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(40).optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    provider: z.preprocess(emptyToUndefined, objectIdSchema.optional()),
    liked: booleanQuery,
    page: pageQuery,
    limit: limitQuery(12, 24),
  })
  .strict();

export const adminGalleryListQuerySchema = z
  .object({
    status: z.preprocess(emptyToUndefined, z.enum(GALLERY_PROJECT_STATUSES).optional()),
    category: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(40).optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    provider: z.preprocess(emptyToUndefined, objectIdSchema.optional()),
    page: pageQuery,
    limit: limitQuery(10, 50),
  })
  .strict();

export const adminGalleryProviderQuerySchema = z
  .object({
    q: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(80).optional()),
    limit: limitQuery(50, 100),
  })
  .strict();

export const createGalleryProjectSchema = z
  .object({
    title: contactFreeString(z.string().trim().min(1, 'Project title is required').max(120)).optional(),
    description: contactFreeString(z.string().trim().max(500)).optional(),
    liveUrl: galleryLiveUrlSchema,
    categories: galleryCategorySchema,
    providerId: galleryProviderIdSchema,
    thumbnailFileId: galleryThumbnailFileIdSchema,
    status: z.enum(GALLERY_PROJECT_STATUSES).optional(),
    featured: z.boolean().optional(),
    displayOrder: z.coerce.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const updateGalleryProjectSchema = z
  .object({
    title: contactFreeString(z.string().trim().min(1, 'Project title is required').max(120)),
    description: contactFreeString(z.string().trim().max(500).nullable().optional()),
    liveUrl: galleryLiveUrlSchema.optional(),
    categories: galleryCategorySchema.optional(),
    providerId: galleryProviderIdSchema.optional(),
    thumbnailFileId: galleryThumbnailFileIdSchema,
    status: z.enum(GALLERY_PROJECT_STATUSES).optional(),
    featured: z.boolean().optional(),
    displayOrder: z.coerce.number().int().min(0).max(10000).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'No gallery project fields to update',
  });

export const galleryProjectStatusSchema = z
  .object({
    status: z.enum(GALLERY_PROJECT_STATUSES),
  })
  .strict();
