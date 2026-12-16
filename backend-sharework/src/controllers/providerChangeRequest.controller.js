import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as changeService from '../services/providerChangeRequest.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const sendBlocked = (res, result) => {
  if (!result?.blocked) return false;
  res.status(HTTP_STATUS.BAD_REQUEST).json({
    success: false,
    blocked: true,
    findings: result.findings,
    preview: result.preview,
    message: result.message,
  });
  return true;
};

export const uploadChangeFiles = asyncHandler(async (req, res) => {
  const result = await changeService.uploadChangeFiles(req.user.id, req.files);
  res.status(HTTP_STATUS.CREATED).json({ success: true, ...result });
});

export const getCurrentChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.getCurrentChangeRequest(req.user.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const listOwnChangeRequests = asyncHandler(async (req, res) => {
  const result = await changeService.listOwnChangeRequests(req.user.id, req.query.page);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const submitChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.submitChangeRequest(req.user.id, req.body);
  if (sendBlocked(res, result)) return;
  res.status(HTTP_STATUS.CREATED).json({ success: true, ...result });
});

export const resubmitChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.resubmitChangeRequest(req.user.id, req.body);
  if (sendBlocked(res, result)) return;
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const listChangeRequests = asyncHandler(async (req, res) => {
  const result = await changeService.listChangeRequests(req.query);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.getChangeRequestForAdmin(req.params.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const approveChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.approveChangeRequest(req.params.id, req.body.generation, req.user);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const rejectChangeRequest = asyncHandler(async (req, res) => {
  const result = await changeService.rejectChangeRequest(
    req.params.id,
    req.body.generation,
    req.body.reason,
    req.user,
  );
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const requestChangeCorrections = asyncHandler(async (req, res) => {
  const result = await changeService.requestChangeCorrections(
    req.params.id,
    req.body.generation,
    req.body.reason,
    req.user,
  );
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});
