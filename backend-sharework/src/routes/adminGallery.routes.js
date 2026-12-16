import { Router } from 'express';
import {
  createGalleryProject,
  deleteGalleryProject,
  getAdminGalleryProject,
  getGalleryStats,
  listAdminGalleryProjects,
  listGalleryProvidersForAdmin,
  setGalleryProjectStatus,
  updateGalleryProject,
  uploadGalleryThumbnail,
} from '../controllers/gallery.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { uploadGalleryThumbnail as uploadGalleryThumbnailFile } from '../middlewares/upload.js';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate.js';
import { adminIdParamSchema } from '../validations/admin.validation.js';
import {
  adminGalleryListQuerySchema,
  adminGalleryProviderQuerySchema,
  createGalleryProjectSchema,
  galleryProjectStatusSchema,
  updateGalleryProjectSchema,
} from '../validations/gallery.validation.js';

const router = Router();

router.use(authenticate, role('admin'));

router.get('/stats', getGalleryStats);
router.get(
  '/providers',
  validateQuery(adminGalleryProviderQuerySchema),
  listGalleryProvidersForAdmin,
);

router.get('/projects', validateQuery(adminGalleryListQuerySchema), listAdminGalleryProjects);
router.post('/projects', validateBody(createGalleryProjectSchema), createGalleryProject);
router.get('/projects/:id', validateParams(adminIdParamSchema), getAdminGalleryProject);
router.put(
  '/projects/:id',
  validateParams(adminIdParamSchema),
  validateBody(updateGalleryProjectSchema),
  updateGalleryProject,
);
router.patch(
  '/projects/:id/status',
  validateParams(adminIdParamSchema),
  validateBody(galleryProjectStatusSchema),
  setGalleryProjectStatus,
);
router.delete('/projects/:id', validateParams(adminIdParamSchema), deleteGalleryProject);

router.post('/uploads/thumbnail', uploadGalleryThumbnailFile, uploadGalleryThumbnail);

export default router;
