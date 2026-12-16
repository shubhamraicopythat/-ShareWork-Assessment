import { Router } from 'express';
import {
  deleteResume,
  dismissNotice,
  getMe,
  getProfile,
  listDismissedNotices,
  updateMe,
  uploadAvatar,
  uploadResume,
} from '../controllers/user.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { uploadAvatarImage, uploadResumeFile } from '../middlewares/upload.js';
import { validateBody, validateParams } from '../middlewares/validate.js';
import {
  dismissNoticeSchema,
  idParamSchema,
  updateMeSchema,
} from '../validations/user.validation.js';

const router = Router();

router.get('/me', authenticate, getMe);
router.put('/me', authenticate, validateBody(updateMeSchema), updateMe);
// Upload a profile picture; the returned URL is saved with the profile.
router.post('/me/avatar', authenticate, uploadAvatarImage, uploadAvatar);
// Talent resume: PDF only, stored in the shared file store, never in the profile document.
router.post('/me/resume', authenticate, role('provider'), uploadResumeFile, uploadResume);
router.delete('/me/resume', authenticate, role('provider'), deleteResume);
// Cut status notices (success/error banners): stored per user, never shown again.
router.get('/me/notices', authenticate, listDismissedNotices);
router.post('/me/notices', authenticate, validateBody(dismissNoticeSchema), dismissNotice);
router.get('/:id/profile', authenticate, validateParams(idParamSchema), getProfile);

export default router;
