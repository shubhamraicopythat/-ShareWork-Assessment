import { Router } from 'express';
import {
  addTimeEntry,
  createRequest,
  decideTimeEntry,
  listRequests,
  updateStatus,
} from '../controllers/hourlyHiring.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { validateBody, validateParams } from '../middlewares/validate.js';
import {
  createHourlyHiringSchema,
  createHourlyTimeEntrySchema,
  decideHourlyTimeEntrySchema,
  hourlyHiringIdParamSchema,
  hourlyTimeEntryParamsSchema,
  updateHourlyHiringStatusSchema,
} from '../validations/hourlyHiring.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', listRequests);
router.post('/', role('customer'), validateBody(createHourlyHiringSchema), createRequest);
router.patch(
  '/:id/status',
  validateParams(hourlyHiringIdParamSchema),
  validateBody(updateHourlyHiringStatusSchema),
  updateStatus,
);
router.post(
  '/:id/time-entries',
  validateParams(hourlyHiringIdParamSchema),
  role('provider'),
  validateBody(createHourlyTimeEntrySchema),
  addTimeEntry,
);
router.patch(
  '/:id/time-entries/:entryId',
  validateParams(hourlyTimeEntryParamsSchema),
  role('customer'),
  validateBody(decideHourlyTimeEntrySchema),
  decideTimeEntry,
);

export default router;
