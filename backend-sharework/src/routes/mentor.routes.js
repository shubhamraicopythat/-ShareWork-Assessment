import { Router } from 'express';
import { chatWithMentor } from '../controllers/mentor.controller.js';
import { optionalAuthenticate } from '../middlewares/auth.js';
import { mentorRateLimiter } from '../middlewares/trafficRateLimit.js';
import { validateBody } from '../middlewares/validate.js';
import { mentorChatSchema } from '../validations/mentor.validation.js';

const router = Router();

router.post(
  '/chat',
  optionalAuthenticate,
  mentorRateLimiter,
  validateBody(mentorChatSchema),
  chatWithMentor,
);

export default router;
