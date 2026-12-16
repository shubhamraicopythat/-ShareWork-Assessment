import mongoose from 'mongoose';

const PROVIDER_ONLINE_NOTIFICATION_STATUSES = Object.freeze([
  'pending',
  'sent',
  'failed',
  'unknown',
]);

const providerOnlineNotificationSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConnectionRequest',
      required: true,
      index: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientEmail: { type: String, required: true, trim: true, maxlength: 320 },
    episodeMs: { type: Number, required: true },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 220 },
    status: {
      type: String,
      enum: PROVIDER_ONLINE_NOTIFICATION_STATUSES,
      required: true,
      default: 'pending',
    },
    attemptCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    claimedAt: { type: Date, default: Date.now },
    recoveryClosed: { type: Boolean, default: false },
    resendMessageId: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { timestamps: true, strict: true },
);

providerOnlineNotificationSchema.index({ idempotencyKey: 1 }, { unique: true });
providerOnlineNotificationSchema.index(
  { requestId: 1, recipientId: 1, episodeMs: 1 },
  { unique: true },
);
providerOnlineNotificationSchema.index({ recoveryClosed: 1, status: 1, claimedAt: 1 });

export default mongoose.model('ProviderOnlineNotification', providerOnlineNotificationSchema);
