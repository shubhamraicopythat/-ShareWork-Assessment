import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as authService from '../services/auth.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const signup = asyncHandler(async (req, res) => {
  // The avatar is stored as an absolute public URL, like the avatar upload route.
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const origin = `${forwardedProto || req.protocol}://${req.get('host')}`;
  const result = await authService.signup(req.body, { origin });

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const result = await authService.verifyOtp(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const resendOtp = asyncHandler(async (req, res) => {
  const result = await authService.resendOtp(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.forgotPassword(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const result = await authService.refreshSession(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const googleProviderSignIn = asyncHandler(async (req, res) => {
  const result = await authService.googleProviderSignIn(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const googleSignIn = asyncHandler(async (req, res) => {
  const result = await authService.googleSignIn(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const googleLink = asyncHandler(async (req, res) => {
  const result = await authService.googleLink(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetPassword(req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
