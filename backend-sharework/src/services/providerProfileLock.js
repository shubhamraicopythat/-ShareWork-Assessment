import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

export const PROFILE_LOCKED_CODE = 'profile_locked';

export const PROFILE_LOCKED_MESSAGE =
  'Approved profile changes need admin review. Submit a change request. Customers keep seeing the approved profile until an admin approves the request.';

export const isApprovedProvider = (user) =>
  user?.role === 'provider' && user?.providerApprovalStatus === 'approved';

/**
 * Blocks provider-controlled writes to live marketplace data after the
 * initial admin approval. Pending, rejected, and legacy providers keep the
 * existing direct-edit behavior. Pass reviewApply only from the change-request
 * apply path. systemOffline is only the socket-disconnect presence reset.
 */
export const assertLiveProviderWrite = (user, options = {}) => {
  if (options.reviewApply === true) return;
  if (options.systemOffline === true) return;
  if (!isApprovedProvider(user)) return;
  throw new AppError(PROFILE_LOCKED_MESSAGE, HTTP_STATUS.FORBIDDEN, { code: PROFILE_LOCKED_CODE });
};
