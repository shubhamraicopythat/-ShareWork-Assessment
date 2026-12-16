import { Router } from 'express';
import {
  forgotPassword,
  googleLink,
  googleProviderSignIn,
  googleSignIn,
  login,
  refresh,
  resendOtp,
  resetPassword,
  signup,
  verifyOtp,
} from '../controllers/auth.controller.js';
import { authRateLimiter, otpSendRateLimiter } from '../middlewares/authRateLimit.js';
import { validateBody } from '../middlewares/validate.js';
import {
  forgotPasswordSchema,
  googleCredentialSchema,
  googleLinkSchema,
  loginSchema,
  refreshTokenSchema,
  resendOtpSchema,
  resetPasswordSchema,
  signupSchema,
  verifyOtpSchema,
} from '../validations/auth.validation.js';

const router = Router();

router.post('/signup', authRateLimiter, validateBody(signupSchema), signup);
router.post('/login', authRateLimiter, validateBody(loginSchema), login);
router.post('/google', authRateLimiter, validateBody(googleCredentialSchema), googleSignIn);
router.post('/google/provider', authRateLimiter, validateBody(googleCredentialSchema), googleProviderSignIn);
router.post('/google/link', authRateLimiter, validateBody(googleLinkSchema), googleLink);
router.post('/verify-otp', authRateLimiter, validateBody(verifyOtpSchema), verifyOtp);
router.post(
  '/resend-otp',
  authRateLimiter,
  otpSendRateLimiter,
  validateBody(resendOtpSchema),
  resendOtp,
);
router.post('/forgot-password', authRateLimiter, otpSendRateLimiter, validateBody(forgotPasswordSchema), forgotPassword);
router.post('/refresh', authRateLimiter, validateBody(refreshTokenSchema), refresh);
router.post('/reset-password', authRateLimiter, validateBody(resetPasswordSchema), resetPassword);

export default router;
