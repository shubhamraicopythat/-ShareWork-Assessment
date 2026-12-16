import { Router } from 'express';
import {
  approveAgreement,
  completeAgreement,
  createAgreement,
  createConversation,
  decideAgreementAddon,
  listAgreementAddons,
  listAgreements,
  listConversations,
  listMessages,
  markConversationRead,
  rejectAgreement,
  requestAgreementAddon,
  sendMessage,
  withdrawAgreementAddon,
} from '../controllers/conversation.controller.js';
import { antiLeakage } from '../middlewares/antiLeakage.js';
import { authenticate } from '../middlewares/auth.js';
import { role } from '../middlewares/role.js';
import { agreementRateLimiter, messageRateLimiter } from '../middlewares/trafficRateLimit.js';
import { uploadChatAttachment } from '../middlewares/upload.js';
import { validateBody, validateParams, validateQuery } from '../middlewares/validate.js';
import {
  agreementAddonParamsSchema,
  agreementParamsSchema,
  conversationIdParamSchema,
  createAgreementAddonSchema,
  createAgreementSchema,
  createConversationSchema,
  decideAgreementAddonSchema,
  listMessagesQuerySchema,
  rejectAgreementSchema,
  sendMessageSchema,
} from '../validations/conversation.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', listConversations);
router.post('/', validateBody(createConversationSchema), createConversation);

router.get(
  '/:id/messages',
  validateParams(conversationIdParamSchema),
  validateQuery(listMessagesQuerySchema),
  listMessages,
);
// Clears this user's unread count for the thread and drops its bell entry.
router.post('/:id/read', validateParams(conversationIdParamSchema), markConversationRead);
router.post(
  '/:id/messages',
  validateParams(conversationIdParamSchema),
  messageRateLimiter,
  uploadChatAttachment,
  validateBody(sendMessageSchema),
  antiLeakage,
  sendMessage,
);

router.post(
  '/:id/agreement',
  validateParams(conversationIdParamSchema),
  role('provider'),
  agreementRateLimiter,
  validateBody(createAgreementSchema),
  createAgreement,
);
router.post(
  '/:id/agreement/:agreementId/approve',
  validateParams(agreementParamsSchema),
  role('customer'),
  approveAgreement,
);
router.post(
  '/:id/agreement/:agreementId/reject',
  validateParams(agreementParamsSchema),
  role('customer'),
  validateBody(rejectAgreementSchema),
  rejectAgreement,
);

router.get(
  '/:id/agreements',
  validateParams(conversationIdParamSchema),
  listAgreements,
);

router.patch(
  '/:id/agreement/:agreementId/complete',
  validateParams(agreementParamsSchema),
  role('provider'),
  completeAgreement,
);
router.post(
  '/:id/agreement/:agreementId/complete',
  validateParams(agreementParamsSchema),
  role('provider'),
  completeAgreement,
);

// Agreement add-ons: the customer requests, the provider decides, then the customer confirms.
router.get(
  '/:id/agreement/:agreementId/addons',
  validateParams(agreementParamsSchema),
  listAgreementAddons,
);
router.post(
  '/:id/agreement/:agreementId/addons',
  validateParams(agreementParamsSchema),
  role('customer'),
  agreementRateLimiter,
  validateBody(createAgreementAddonSchema),
  requestAgreementAddon,
);
router.post(
  '/:id/agreement/:agreementId/addons/:addonRequestId/decision',
  validateParams(agreementAddonParamsSchema),
  role('provider'),
  validateBody(decideAgreementAddonSchema),
  decideAgreementAddon,
);
router.delete(
  '/:id/agreement/:agreementId/addons/:addonRequestId',
  validateParams(agreementAddonParamsSchema),
  role('customer'),
  withdrawAgreementAddon,
);

export default router;
