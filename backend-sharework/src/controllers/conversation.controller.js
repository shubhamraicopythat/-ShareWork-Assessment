import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as agreementAddonService from '../services/agreementAddon.service.js';
import * as conversationService from '../services/conversation.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listConversations = asyncHandler(async (req, res) => {
  const result = await conversationService.listConversations(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const createConversation = asyncHandler(async (req, res) => {
  const result = await conversationService.createConversation(req.user, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const listMessages = asyncHandler(async (req, res) => {
  const result = await conversationService.listMessages(req.user.id, req.params.id, req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAdminConversations = asyncHandler(async (req, res) => {
  const result = await conversationService.listConversationsForAdmin(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getAdminUnreadMessageCount = asyncHandler(async (_req, res) => {
  const result = await conversationService.getUnreadMessageTotal();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAdminConversationMessages = asyncHandler(async (req, res) => {
  const result = await conversationService.listMessagesForAdmin(req.params.id, req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const markConversationRead = asyncHandler(async (req, res) => {
  const result = await conversationService.markConversationRead(req.user.id, req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const result = await conversationService.sendMessage(
    req.user.id,
    req.params.id,
    req.body,
    req.file,
  );

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const createAgreement = asyncHandler(async (req, res) => {
  const result = await conversationService.createAgreement(req.user, req.params.id, req.body);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const approveAgreement = asyncHandler(async (req, res) => {
  const result = await conversationService.approveAgreement(
    req.user,
    req.params.id,
    req.params.agreementId,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const rejectAgreement = asyncHandler(async (req, res) => {
  const result = await conversationService.rejectAgreement(
    req.user,
    req.params.id,
    req.params.agreementId,
    req.body,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const completeAgreement = asyncHandler(async (req, res) => {
  const result = await conversationService.completeAgreement(
    req.user,
    req.params.id,
    req.params.agreementId,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAgreements = asyncHandler(async (req, res) => {
  const result = await conversationService.listConversationAgreements(req.user.id, req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAgreementAddons = asyncHandler(async (req, res) => {
  const result = await agreementAddonService.listAgreementAddons(
    req.user,
    req.params.id,
    req.params.agreementId,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const requestAgreementAddon = asyncHandler(async (req, res) => {
  const result = await agreementAddonService.requestAgreementAddon(
    req.user,
    req.params.id,
    req.params.agreementId,
    req.body,
  );

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const decideAgreementAddon = asyncHandler(async (req, res) => {
  const result = await agreementAddonService.decideAgreementAddon(
    req.user,
    req.params.id,
    req.params.agreementId,
    req.params.addonRequestId,
    req.body,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const withdrawAgreementAddon = asyncHandler(async (req, res) => {
  const result = await agreementAddonService.withdrawAgreementAddon(
    req.user,
    req.params.id,
    req.params.agreementId,
    req.params.addonRequestId,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
