import mongoose from 'mongoose';

export const CONNECTION_NOTIFICATION_STATUSES = Object.freeze([
  'pending',
  'sent',
  'failed',
  'unknown',
]);

export const CONNECTION_NOTIFICATION_EVENTS = Object.freeze([
  'admin_new_request',
  'customer_confirmation',
  'customer_pending',
]);

const connectionRequestNotificationSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ConnectionRequest',
      required: true,
      index: true,
    },
    event: { type: String, enum: CONNECTION_NOTIFICATION_EVENTS, required: true },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientEmail: { type: String, required: true, trim: true, maxlength: 320 },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 180 },
    status: {
      type: String,
      enum: CONNECTION_NOTIFICATION_STATUSES,
      required: true,
      default: 'pending',
    },
    snapshotStatus: { type: String, required: true, trim: true, maxlength: 20 },
    attemptCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    claimedAt: { type: Date, default: Date.now },
    recoveryClosed: { type: Boolean, default: false },
    resendMessageId: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { timestamps: true, strict: true },
);

connectionRequestNotificationSchema.index({ idempotencyKey: 1 }, { unique: true });
connectionRequestNotificationSchema.index(
  { requestId: 1, event: 1, recipientId: 1 },
  { unique: true },
);
connectionRequestNotificationSchema.index({ recoveryClosed: 1, status: 1, claimedAt: 1 });

export default mongoose.model(
  'ConnectionRequestNotification',
  connectionRequestNotificationSchema,
);
