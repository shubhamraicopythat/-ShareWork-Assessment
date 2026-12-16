import { Router } from 'express';
import { getPublicLanding } from '../controllers/landing.controller.js';

const router = Router();

router.get('/', getPublicLanding);

export default router;
