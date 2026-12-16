import { HTTP_STATUS } from '../constants/httpStatus.js';
import { DRAFT_PAYLOAD_LIMIT, providerDraftSchema } from '../validations/providerOnboarding.validation.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as onboardingService from '../services/providerOnboarding.service.js';

const requestOrigin = (req) => {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return `${forwardedProto || req.protocol}://${req.get('host')}`;
};

export const getDraft = asyncHandler(async (req, res) => {
  const result = await onboardingService.getOnboardingDraft(req.user.id, requestOrigin(req));
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const saveDraft = asyncHandler(async (req, res) => {
  const size = Buffer.byteLength(JSON.stringify(req.body ?? {}), 'utf8');
  if (size > DRAFT_PAYLOAD_LIMIT) {
    throw new AppError('Draft is too large.', HTTP_STATUS.BAD_REQUEST);
  }
  const patch = providerDraftSchema.parse(req.body ?? {});
  const result = await onboardingService.saveOnboardingDraft(req.user.id, patch);
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const uploadResume = asyncHandler(async (req, res) => {
  const result = await onboardingService.stageOnboardingResume(req.user.id, req.file);
  res.status(HTTP_STATUS.CREATED).json({ success: true, resume: result });
});

export const completeOnboarding = asyncHandler(async (req, res) => {
  const result = await onboardingService.completeOnboarding(req.user.id, requestOrigin(req));
  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});
