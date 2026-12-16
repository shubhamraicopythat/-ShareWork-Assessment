import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as providerAddonService from '../services/providerAddon.service.js';
import { resubmitProviderReview } from '../services/providerApproval.service.js';
import * as providerService from '../services/provider.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listGigs = asyncHandler(async (req, res) => {
  const result = await providerService.listProviderGigs(req.params.id, req.user?.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const resubmitApproval = asyncHandler(async (req, res) => {
  const result = await resubmitProviderReview(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getDashboardStats = asyncHandler(async (req, res) => {
  const result = await providerService.getDashboardStats(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getEarnings = asyncHandler(async (req, res) => {
  const result = await providerService.getEarnings(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const updateAvailability = asyncHandler(async (req, res) => {
  const result = await providerService.updateAvailability(req.user.id, req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const toggleOnlineStatus = asyncHandler(async (req, res) => {
  const result = await providerService.toggleOnlineStatus(req.user.id, req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const requestWithdrawal = asyncHandler(async (req, res) => {
  const result = await providerService.requestWithdrawal(req.user.id, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const listAddons = asyncHandler(async (req, res) => {
  const result = await providerAddonService.listProviderAddons(req.user, req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const createAddon = asyncHandler(async (req, res) => {
  const result = await providerAddonService.createProviderAddon(req.user, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const updateAddon = asyncHandler(async (req, res) => {
  const result = await providerAddonService.updateProviderAddon(req.user, req.params.id, req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const archiveAddon = asyncHandler(async (req, res) => {
  const result = await providerAddonService.archiveProviderAddon(req.user, req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const toggleCatalogAddon = asyncHandler(async (req, res) => {
  const result = await providerAddonService.toggleProviderCatalogAddon(
    req.user,
    req.params.catalogId,
    req.body,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
