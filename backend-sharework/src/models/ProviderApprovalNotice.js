import mongoose from 'mongoose';

export const PROVIDER_APPROVAL_NOTICE_STATUSES = Object.freeze([
  'pending',
  'sent',
  'failed',
  'unknown',
]);

export const PROVIDER_APPROVAL_NOTICE_EVENTS = Object.freeze([
  'review_requested',
  'approved',
  'rejected',
  'change_submitted',
  'change_approved',
  'change_rejected',
  'change_corrections',
]);

export const PROVIDER_APPROVAL_NOTICE_CHANNELS = Object.freeze(['email', 'in_app']);

const providerApprovalNoticeSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    event: { type: String, enum: PROVIDER_APPROVAL_NOTICE_EVENTS, required: true },
    generation: { type: Number, required: true, min: 1 },
    channel: { type: String, enum: PROVIDER_APPROVAL_NOTICE_CHANNELS, required: true },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientEmail: { type: String, trim: true, maxlength: 320, default: '' },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 200 },
    status: {
      type: String,
      enum: PROVIDER_APPROVAL_NOTICE_STATUSES,
      required: true,
      default: 'pending',
    },
    attemptCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    claimedAt: { type: Date, default: Date.now },
    recoveryClosed: { type: Boolean, default: false },
    resendMessageId: { type: String, trim: true, maxlength: 120, default: '' },
    requestId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProviderProfileChangeRequest' },
  },
  { timestamps: true, strict: true },
);

providerApprovalNoticeSchema.index({ idempotencyKey: 1 }, { unique: true });
providerApprovalNoticeSchema.index({ recoveryClosed: 1, status: 1, claimedAt: 1 });

export default mongoose.model('ProviderApprovalNotice', providerApprovalNoticeSchema);
