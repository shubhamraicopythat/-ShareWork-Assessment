import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getLandingPage } from '../services/landing.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getPublicLanding = asyncHandler(async (_req, res) => {
  const { data, cache } = await getLandingPage();
  res.setHeader('X-Landing-Cache', cache);
  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...data,
  });
});
