import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as adminService from '../services/admin.service.js';
import {
  deleteUserAccount,
  previewUserDeletion,
} from '../services/accountDeletion.service.js';
import {
  getIncidentForAdmin,
  listIncidentsForAdmin,
  overrideIncidentAccount,
  reopenConversation,
} from '../services/moderationCase.service.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStats = asyncHandler(async (_req, res) => {
  const result = await adminService.getStats();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const result = await adminService.listUsers(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getUser = asyncHandler(async (req, res) => {
  const result = await adminService.getUser(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listProjects = asyncHandler(async (req, res) => {
  const result = await adminService.listProjects(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getProject = asyncHandler(async (req, res) => {
  const result = await adminService.getProject(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listEscrows = asyncHandler(async (_req, res) => {
  const result = await adminService.listEscrows();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listTransactions = asyncHandler(async (req, res) => {
  const result = await adminService.listTransactions(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listWithdrawals = asyncHandler(async (req, res) => {
  const result = await adminService.listWithdrawals(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listLeakageLogs = asyncHandler(async (req, res) => {
  const result = await adminService.listLeakageLogs(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getLeakageLog = asyncHandler(async (req, res) => {
  const result = await adminService.getLeakageLog(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const keepProviderBlocked = asyncHandler(async (req, res) => {
  const result = await adminService.keepProviderBlocked(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listDisputes = asyncHandler(async (req, res) => {
  const result = await adminService.listDisputes(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listCategories = asyncHandler(async (_req, res) => {
  const result = await adminService.listCategories();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const createCategory = asyncHandler(async (req, res) => {
  const result = await adminService.createCategory(req.body, req.user);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const result = await adminService.updateCategory(req.params.id, req.body, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const result = await adminService.deleteCategory(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAddonCatalog = asyncHandler(async (req, res) => {
  const result = await adminService.listAddonCatalog(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const createAddonCatalog = asyncHandler(async (req, res) => {
  const result = await adminService.createAddonCatalog(req.body, req.user);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const updateAddonCatalog = asyncHandler(async (req, res) => {
  const result = await adminService.updateAddonCatalog(req.params.id, req.body, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const deleteAddonCatalog = asyncHandler(async (req, res) => {
  const result = await adminService.deleteAddonCatalog(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getSettings = asyncHandler(async (_req, res) => {
  const result = await adminService.getSettings();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const result = await adminService.updateSettings(req.body, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const resolveDispute = asyncHandler(async (req, res) => {
  const result = await adminService.resolveDispute(req.params.id, req.body, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const forceReleaseProject = asyncHandler(async (req, res) => {
  const result = await adminService.forceReleaseProject(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const setUserBanStatus = asyncHandler(async (req, res) => {
  const result = await adminService.setUserBanStatus(req.params.id, req.body, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getUserDeletionPreview = asyncHandler(async (req, res) => {
  const result = await previewUserDeletion(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const deleteUser = asyncHandler(async (req, res) => {
  const result = await deleteUserAccount(req.params.id, req.body ?? {}, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const approveProvider = asyncHandler(async (req, res) => {
  const result = await adminService.approveProvider(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const rejectProvider = asyncHandler(async (req, res) => {
  const result = await adminService.rejectProvider(req.params.id, req.body.reason, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const messageProvider = asyncHandler(async (req, res) => {
  const result = await adminService.messageProvider(
    req.params.id,
    req.body.message,
    req.user,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listModerationIncidents = asyncHandler(async (req, res) => {
  const result = await listIncidentsForAdmin(req.query);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const getModerationIncident = asyncHandler(async (req, res) => {
  const incident = await getIncidentForAdmin(req.params.id, req.user);
  if (!incident) throw new AppError('Incident not found', HTTP_STATUS.NOT_FOUND);
  res.status(HTTP_STATUS.OK).json({ success: true, incident });
});

export const postModerationOverride = asyncHandler(async (req, res) => {
  const incident = await overrideIncidentAccount(req.params.id, req.body, req.user);
  if (!incident) throw new AppError('Incident not found', HTTP_STATUS.NOT_FOUND);
  res.status(HTTP_STATUS.OK).json({ success: true, incident });
});

export const postReopenConversation = asyncHandler(async (req, res) => {
  const conversation = await reopenConversation(req.params.id, req.body, req.user);
  if (!conversation) throw new AppError('Conversation not found', HTTP_STATUS.NOT_FOUND);
  res.status(HTTP_STATUS.OK).json({ success: true, conversation });
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const result = await adminService.listAdminAuditLogs(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listPaymentReviews = asyncHandler(async (req, res) => {
  const result = await adminService.listPaymentReviewsForAdmin(req.query);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const postReconcilePaymentOrder = asyncHandler(async (req, res) => {
  const result = await adminService.reconcilePaymentOrder(req.user, req.params.orderId);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const postReconcilePaymentRefund = asyncHandler(async (req, res) => {
  const result = await adminService.reconcilePaymentRefund(req.user, req.params.orderId, req.body.refundId);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const postReplaceFailedRefund = asyncHandler(async (req, res) => {
  const result = await adminService.replaceFailedPaymentRefund(req.user, req.params.orderId, req.body.kind);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});
