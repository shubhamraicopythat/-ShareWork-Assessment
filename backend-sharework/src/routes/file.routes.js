import { Router } from 'express';
import { deleteFile, downloadFile } from '../controllers/file.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.js';
import { validateParams } from '../middlewares/validate.js';
import { idParamSchema } from '../validations/user.validation.js';

const router = Router();

// Download / view — portfolio is public; deliverable and attachment require a participant JWT.
router.get('/:id', optionalAuthenticate, validateParams(idParamSchema), downloadFile);

// Delete — only the owning user may delete their own file.
router.delete('/:id', authenticate, validateParams(idParamSchema), deleteFile);

export default router;
