import { Router } from 'express';
import { createConnectionRequest } from '../controllers/connectionRequest.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { validateBody } from '../middlewares/validate.js';
import { createConnectionRequestSchema } from '../validations/connectionRequest.validation.js';

const router = Router();

router.use(authenticate, role('customer'));
router.post('/', validateBody(createConnectionRequestSchema), createConnectionRequest);

export default router;
