import { Router } from 'express';
import { publicSearch } from '../controllers/customer.controller.js';
import { validateQuery } from '../middlewares/validate.js';
import { discoverQuerySchema } from '../validations/customer.validation.js';

const router = Router();

/** Public landing search: no auth. Query: search, category, page (subset of discover filters). */
router.get('/', validateQuery(discoverQuerySchema), publicSearch);

export default router;
