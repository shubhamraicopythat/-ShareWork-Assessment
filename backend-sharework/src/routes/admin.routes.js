import { Router } from 'express';
import {
  createAddonCatalog,
  createCategory,
  deleteAddonCatalog,
  deleteCategory,
  deleteUser,
  getUserDeletionPreview,
  forceReleaseProject,
  getProject,
  getSettings,
  approveProvider,
  getStats,
  getUser,
  rejectProvider,
  getLeakageLog,
  getModerationIncident,
  keepProviderBlocked,
  listAddonCatalog,
  listAuditLogs,
  listCategories,
  listDisputes,
  listEscrows,
  listLeakageLogs,
  listModerationIncidents,
  listPaymentReviews,
  listProjects,
  listTransactions,
  listUsers,
  messageProvider,
  listWithdrawals,
  postModerationOverride,
  postReconcilePaymentOrder,
  postReconcilePaymentRefund,
  postReplaceFailedRefund,
  postReopenConversation,
  resolveDispute,
  setUserBanStatus,
  updateAddonCatalog,
  updateCategory,
  updateSettings,
} from '../controllers/admin.controller.js';
import {
  getAdminConnectionRequest,
  listAdminConnectionRequests,
  patchAdminConnectionRequestStatus,
} from '../controllers/connectionRequest.controller.js';
import {
  approveChangeRequest,
  getChangeRequest,
  listChangeRequests,
  rejectChangeRequest,
  requestChangeCorrections,
} from '../controllers/providerChangeRequest.controller.js';
import {
  getAdminUnreadMessageCount,
  listAdminConversations,
  listAdminConversationMessages,
} from '../controllers/conversation.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { adminReconcileRateLimiter } from '../middlewares/trafficRateLimit.js';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate.js';
import {
  adminIdParamSchema,
  banUserSchema,
  deleteUserSchema,
  createAddonCatalogSchema,
  createCategorySchema,
  listAddonCatalogQuerySchema,
  rejectProviderSchema,
  listAdminAuditQuerySchema,
  listAdminDisputesQuerySchema,
  listAdminProjectsQuerySchema,
  listAdminTransactionsQuerySchema,
  listAdminUsersQuerySchema,
  listAdminWithdrawalsQuerySchema,
  listLeakageLogsQuerySchema,
  listModerationIncidentsQuerySchema,
  providerMessageSchema,
  moderationOverrideSchema,
  reopenConversationSchema,
  resolveDisputeSchema,
  updateAddonCatalogSchema,
  updateAdminSettingsSchema,
  updateCategorySchema,
  listPaymentReviewsQuerySchema,
  paymentReviewOrderParamSchema,
  reconcilePaymentOrderSchema,
  reconcileRefundSchema,
  replaceFailedRefundSchema,
} from '../validations/admin.validation.js';
import {
  listConnectionRequestsQuerySchema,
  updateConnectionRequestStatusSchema,
} from '../validations/connectionRequest.validation.js';
import {
  listAdminConversationsQuerySchema,
  listMessagesQuerySchema,
} from '../validations/conversation.validation.js';
import {
  listProviderChangeQuerySchema,
  providerChangeApproveSchema,
  providerChangeDecisionSchema,
} from '../validations/providerChangeRequest.validation.js';

const router = Router();

router.use(authenticate, role('admin'));

router.get('/stats', getStats);
router.get('/users', validateQuery(listAdminUsersQuerySchema), listUsers);
router.get('/users/:id', validateParams(adminIdParamSchema), getUser);
router.get(
  '/users/:id/deletion-preview',
  validateParams(adminIdParamSchema),
  getUserDeletionPreview,
);
router.delete('/users/:id', validateParams(adminIdParamSchema), validateBody(deleteUserSchema), deleteUser);
router.get('/projects', validateQuery(listAdminProjectsQuerySchema), listProjects);
router.get('/projects/:id', validateParams(adminIdParamSchema), getProject);
router.post(
  '/projects/:id/force-release',
  validateParams(adminIdParamSchema),
  forceReleaseProject,
);
router.get('/escrows', listEscrows);
router.get('/transactions', validateQuery(listAdminTransactionsQuerySchema), listTransactions);
router.get('/withdrawals', validateQuery(listAdminWithdrawalsQuerySchema), listWithdrawals);
router.get('/moderation-incidents', validateQuery(listModerationIncidentsQuerySchema), listModerationIncidents);
router.get('/moderation-incidents/:id', validateParams(adminIdParamSchema), getModerationIncident);
router.post(
  '/moderation-incidents/:id/override',
  validateParams(adminIdParamSchema),
  validateBody(moderationOverrideSchema),
  postModerationOverride,
);
router.post(
  '/conversations/:id/reopen',
  validateParams(adminIdParamSchema),
  validateBody(reopenConversationSchema),
  postReopenConversation,
);
router.get('/leakage-logs', validateQuery(listLeakageLogsQuerySchema), listLeakageLogs);
router.get('/leakage-logs/:id', validateParams(adminIdParamSchema), getLeakageLog);
router.post('/leakage-logs/:id/keep-blocked', validateParams(adminIdParamSchema), keepProviderBlocked);
router.get('/disputes', validateQuery(listAdminDisputesQuerySchema), listDisputes);
router.get('/categories', listCategories);
router.post('/categories', validateBody(createCategorySchema), createCategory);
router.put(
  '/categories/:id',
  validateParams(adminIdParamSchema),
  validateBody(updateCategorySchema),
  updateCategory,
);
router.delete('/categories/:id', validateParams(adminIdParamSchema), deleteCategory);

// Fixed per-category add-on catalog shared by every provider in that category.
router.get('/addons', validateQuery(listAddonCatalogQuerySchema), listAddonCatalog);
router.post('/addons', validateBody(createAddonCatalogSchema), createAddonCatalog);
router.put(
  '/addons/:id',
  validateParams(adminIdParamSchema),
  validateBody(updateAddonCatalogSchema),
  updateAddonCatalog,
);
router.delete('/addons/:id', validateParams(adminIdParamSchema), deleteAddonCatalog);
router.get('/settings', getSettings);
router.put('/settings', validateBody(updateAdminSettingsSchema), updateSettings);
router.get('/audit-logs', validateQuery(listAdminAuditQuerySchema), listAuditLogs);
router.get('/payment-reviews', validateQuery(listPaymentReviewsQuerySchema), listPaymentReviews);
router.post(
  '/payment-reviews/:orderId/reconcile',
  adminReconcileRateLimiter,
  validateParams(paymentReviewOrderParamSchema),
  validateBody(reconcilePaymentOrderSchema),
  postReconcilePaymentOrder,
);
router.post(
  '/payment-reviews/:orderId/refunds/reconcile',
  adminReconcileRateLimiter,
  validateParams(paymentReviewOrderParamSchema),
  validateBody(reconcileRefundSchema),
  postReconcilePaymentRefund,
);
router.post(
  '/payment-reviews/:orderId/refunds/replace',
  adminReconcileRateLimiter,
  validateParams(paymentReviewOrderParamSchema),
  validateBody(replaceFailedRefundSchema),
  postReplaceFailedRefund,
);
router.get(
  '/connection-requests',
  validateQuery(listConnectionRequestsQuerySchema),
  listAdminConnectionRequests,
);
router.get(
  '/connection-requests/:id',
  validateParams(adminIdParamSchema),
  getAdminConnectionRequest,
);
router.patch(
  '/connection-requests/:id/status',
  validateParams(adminIdParamSchema),
  validateBody(updateConnectionRequestStatusSchema),
  patchAdminConnectionRequestStatus,
);
router.get(
  '/conversations',
  validateQuery(listAdminConversationsQuerySchema),
  listAdminConversations,
);
router.get('/conversations/unread-count', getAdminUnreadMessageCount);
router.get(
  '/conversations/:id/messages',
  validateParams(adminIdParamSchema),
  validateQuery(listMessagesQuerySchema),
  listAdminConversationMessages,
);
router.post(
  '/disputes/:id/resolve',
  validateParams(adminIdParamSchema),
  validateBody(resolveDisputeSchema),
  resolveDispute,
);
router.put(
  '/users/:id/ban',
  validateParams(adminIdParamSchema),
  validateBody(banUserSchema),
  setUserBanStatus,
);
router.post(
  '/providers/:id/approve',
  validateParams(adminIdParamSchema),
  approveProvider,
);
router.post(
  '/providers/:id/reject',
  validateParams(adminIdParamSchema),
  validateBody(rejectProviderSchema),
  rejectProvider,
);
router.post(
  '/providers/:id/message',
  validateParams(adminIdParamSchema),
  validateBody(providerMessageSchema),
  messageProvider,
);

router.get(
  '/provider-change-requests',
  validateQuery(listProviderChangeQuerySchema),
  listChangeRequests,
);
router.get(
  '/provider-change-requests/:id',
  validateParams(adminIdParamSchema),
  getChangeRequest,
);
router.post(
  '/provider-change-requests/:id/approve',
  validateParams(adminIdParamSchema),
  validateBody(providerChangeApproveSchema),
  approveChangeRequest,
);
router.post(
  '/provider-change-requests/:id/reject',
  validateParams(adminIdParamSchema),
  validateBody(providerChangeDecisionSchema),
  rejectChangeRequest,
);
router.post(
  '/provider-change-requests/:id/corrections',
  validateParams(adminIdParamSchema),
  validateBody(providerChangeDecisionSchema),
  requestChangeCorrections,
);

export default router;
