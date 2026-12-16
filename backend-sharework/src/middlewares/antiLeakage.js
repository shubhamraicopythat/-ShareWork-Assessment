import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Recording and account blocks happen once inside conversation.service sendMessage.
 * This middleware stays on the route so the HTTP path still has an explicit hook,
 * without writing a second violation for the same request.
 */
export const antiLeakage = asyncHandler(async (req, _res, next) => {
  if (req.body && typeof req.body.content === 'string' && req.body.content.length > 5000) {
    throw new AppError('Message is too long', HTTP_STATUS.BAD_REQUEST);
  }
  next();
});
