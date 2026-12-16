import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as hourlyHiringService from '../services/hourlyHiring.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const createRequest = asyncHandler(async (req, res) => {
  const result = await hourlyHiringService.createHourlyHiringRequest(req.user, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const listRequests = asyncHandler(async (req, res) => {
  const result = await hourlyHiringService.listHourlyHiringRequests(req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const updateStatus = asyncHandler(async (req, res) => {
  const result = await hourlyHiringService.updateHourlyHiringStatus(
    req.user,
    req.params.id,
    req.body,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const addTimeEntry = asyncHandler(async (req, res) => {
  const result = await hourlyHiringService.addHourlyTimeEntry(req.user, req.params.id, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const decideTimeEntry = asyncHandler(async (req, res) => {
  const result = await hourlyHiringService.decideHourlyTimeEntry(
    req.user,
    req.params.id,
    req.params.entryId,
    req.body,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
