import { Router } from 'express';
import {
  archiveAddon,
  createAddon,
  getDashboardStats,
  getEarnings,
  resubmitApproval,
  listAddons,
  listGigs,
  requestWithdrawal,
  toggleCatalogAddon,
  toggleOnlineStatus,
  updateAddon,
  updateAvailability,
} from '../controllers/provider.controller.js';
import {
  getCurrentChangeRequest,
  listOwnChangeRequests,
  resubmitChangeRequest,
  submitChangeRequest,
  uploadChangeFiles,
} from '../controllers/providerChangeRequest.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate.js';
import {
  providerAddonQuerySchema,
  providerAddonParamsSchema,
} from '../validations/provider.validation.js';
import {
  createProviderAddonSchema,
  providerCatalogParamsSchema,
  providerCatalogToggleSchema,
  updateProviderAddonSchema,
} from '../validations/providerAddon.validation.js';
import {
  providerAvailabilitySchema,
  providerOnlineStatusSchema,
  providerWithdrawalSchema,
} from '../validations/provider.validation.js';
import { idParamSchema } from '../validations/user.validation.js';
import { publicProviderProfile, talentResume } from '../controllers/customer.controller.js';
import { uploadPortfolioImages, uploadResumeFile } from '../middlewares/upload.js';
import {
  completeOnboarding,
  getDraft,
  saveDraft,
  uploadResume,
} from '../controllers/providerOnboarding.controller.js';
import {
  listProviderChangeQuerySchema,
  providerChangePayloadSchema,
  providerChangeResubmitSchema,
} from '../validations/providerChangeRequest.validation.js';

const router = Router();

// Public: a shared profile link must render for visitors who are not signed in.
router.get('/:id/profile', validateParams(idParamSchema), publicProviderProfile);
// Resume metadata is private hiring data: authenticated customers/admins only.
router.get('/:id/resume', authenticate, validateParams(idParamSchema), talentResume);

router.get('/:id/gigs', authenticate, validateParams(idParamSchema), listGigs);

export const providerAccountRouter = Router();

providerAccountRouter.use(authenticate, role('provider'));
providerAccountRouter.get('/onboarding/draft', getDraft);
providerAccountRouter.put('/onboarding/draft', saveDraft);
providerAccountRouter.post('/onboarding/resume', uploadResumeFile, uploadResume);
providerAccountRouter.post('/onboarding/complete', completeOnboarding);
providerAccountRouter.post('/approval/resubmit', resubmitApproval);
providerAccountRouter.get(
  '/change-requests/current',
  getCurrentChangeRequest,
);
providerAccountRouter.get(
  '/change-requests',
  validateQuery(listProviderChangeQuerySchema),
  listOwnChangeRequests,
);
providerAccountRouter.post(
  '/change-requests/uploads',
  uploadPortfolioImages,
  uploadChangeFiles,
);
providerAccountRouter.post(
  '/change-requests',
  validateBody(providerChangePayloadSchema),
  submitChangeRequest,
);
providerAccountRouter.put(
  '/change-requests/current',
  validateBody(providerChangeResubmitSchema),
  resubmitChangeRequest,
);
providerAccountRouter.get('/dashboard/stats', getDashboardStats);
providerAccountRouter.get('/earnings', getEarnings);
providerAccountRouter.post(
  '/availability',
  validateBody(providerAvailabilitySchema),
  updateAvailability,
);
providerAccountRouter.put(
  '/availability/toggle-online',
  validateBody(providerOnlineStatusSchema),
  toggleOnlineStatus,
);
providerAccountRouter.post(
  '/withdraw',
  validateBody(providerWithdrawalSchema),
  requestWithdrawal,
);

// Add-ons the provider offers per category; customers request them inside an agreement.
providerAccountRouter.get('/addons', validateQuery(providerAddonQuerySchema), listAddons);
providerAccountRouter.post('/addons', validateBody(createProviderAddonSchema), createAddon);
providerAccountRouter.put(
  '/addons/:id',
  validateParams(providerAddonParamsSchema),
  validateBody(updateProviderAddonSchema),
  updateAddon,
);
providerAccountRouter.delete(
  '/addons/:id',
  validateParams(providerAddonParamsSchema),
  archiveAddon,
);
// Catalog add-ons suggested for the provider's category; the provider only turns them on or off.
providerAccountRouter.put(
  '/addons/catalog/:catalogId',
  validateParams(providerCatalogParamsSchema),
  validateBody(providerCatalogToggleSchema),
  toggleCatalogAddon,
);

export default router;
