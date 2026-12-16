import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as customerService from '../services/customer.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const discover = asyncHandler(async (req, res) => {
  const result = await customerService.discoverProviders(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const publicProviderProfile = asyncHandler(async (req, res) => {
  const provider = await customerService.publicProviderCard(req.params.id);

  if (!provider) {
    return res.status(HTTP_STATUS.NOT_FOUND).json({
      success: false,
      message: 'Provider not found.',
    });
  }

  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');
  res.status(HTTP_STATUS.OK).json({ success: true, provider });
});

export const talentResume = asyncHandler(async (req, res) => {
  const result = await customerService.getTalentResume(req.user, req.params.id);

  res.setHeader('Cache-Control', 'private, no-store');
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const publicSearch = asyncHandler(async (req, res) => {
  const [result, categories] = await Promise.all([
    customerService.searchProviders(req.query),
    customerService.listPopularCategories(),
  ]);

  res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');
  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
    categories,
  });
});
