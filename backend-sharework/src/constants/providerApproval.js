export const PROVIDER_APPROVAL_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);

export const HIDDEN_PROVIDER_APPROVAL = Object.freeze(['pending', 'rejected']);

/** Missing, null, and approved stay visible. Pending and rejected do not. */
export const visibleProviderFields = Object.freeze({
  role: 'provider',
  isBanned: { $ne: true },
  providerApprovalStatus: { $nin: HIDDEN_PROVIDER_APPROVAL },
});

export const visibleProviderUserFields = Object.freeze({
  'user.role': 'provider',
  'user.isBanned': { $ne: true },
  'user.providerApprovalStatus': { $nin: HIDDEN_PROVIDER_APPROVAL },
});

export const providerApprovalHidden = (user) =>
  user?.providerApprovalStatus === 'pending' || user?.providerApprovalStatus === 'rejected';

export const knownProviderApproval = (status) => PROVIDER_APPROVAL_STATUSES.includes(status);
