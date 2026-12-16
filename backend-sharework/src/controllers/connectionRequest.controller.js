import { HTTP_STATUS } from '../constants/httpStatus.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { scheduleConnectionRequestEmails } from '../services/connectionRequestEmail.service.js';
import {
  customerNoticeFor,
  getConnectionRequest,
  listConnectionRequests,
  openConnectionRequest,
  toCustomerConnectionRequest,
  updateConnectionRequestStatus,
} from '../services/connectionRequest.service.js';

export const createConnectionRequest = asyncHandler(async (req, res) => {
  const result = await openConnectionRequest(req.user, req.body);
  if (result.notify) {
    scheduleConnectionRequestEmails(result.request._id);
  }

  res.status(result.created ? HTTP_STATUS.CREATED : HTTP_STATUS.OK).json({
    success: true,
    conversation: result.conversation,
    connectionRequest: toCustomerConnectionRequest(result.request),
    notice: customerNoticeFor(result.request),
  });
});

export const listAdminConnectionRequests = asyncHandler(async (req, res) => {
  const result = await listConnectionRequests(req.query);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getAdminConnectionRequest = asyncHandler(async (req, res) => {
  const result = await getConnectionRequest(req.params.id);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const patchAdminConnectionRequestStatus = asyncHandler(async (req, res) => {
  const result = await updateConnectionRequestStatus(req.user, req.params.id, req.body);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});
