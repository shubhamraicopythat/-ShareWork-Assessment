import { Router } from 'express';
import {
  getPublicGalleryProject,
  likeGalleryProject,
  listLikedGalleryProjects,
  listPublicGalleryProjects,
  unlikeGalleryProject,
} from '../controllers/gallery.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { validateParams, validateQuery } from '../middlewares/validate.js';
import {
  galleryListQuerySchema,
  galleryProjectIdParamSchema,
} from '../validations/gallery.validation.js';

const router = Router();

// Public gallery: only published projects. Optional auth adds the customer's
// liked state so the same endpoint serves signed-out and signed-in previews.
router.get(
  '/projects',
  optionalAuthenticate,
  validateQuery(galleryListQuerySchema),
  listPublicGalleryProjects,
);
router.get(
  '/projects/:id',
  optionalAuthenticate,
  validateParams(galleryProjectIdParamSchema),
  getPublicGalleryProject,
);

// Favourites and likes always use the authenticated customer identity.
router.get(
  '/liked',
  authenticate,
  role('customer'),
  validateQuery(galleryListQuerySchema),
  listLikedGalleryProjects,
);
router.post(
  '/projects/:id/like',
  authenticate,
  role('customer'),
  validateParams(galleryProjectIdParamSchema),
  likeGalleryProject,
);
router.delete(
  '/projects/:id/like',
  authenticate,
  role('customer'),
  validateParams(galleryProjectIdParamSchema),
  unlikeGalleryProject,
);

export default router;
