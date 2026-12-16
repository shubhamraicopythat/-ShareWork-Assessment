import mongoose from 'mongoose';

const moderationAlertSchema = new mongoose.Schema(
  {
    violationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LeakageLog',
      required: true,
      index: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ModerationIncident', index: true },
    kind: {
      type: String,
      enum: ['legacy', 'hold', 'final_block', 'restore', 'admin_open'],
      default: 'legacy',
    },
    decisionVersion: { type: Number, default: 1, min: 1 },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientEmail: { type: String, trim: true, maxlength: 320, default: '' },
    channel: { type: String, enum: ['email', 'in_app'], required: true },
    idempotencyKey: { type: String, required: true, trim: true, maxlength: 180 },
    status: { type: String, enum: ['pending', 'sent', 'failed', 'unknown'], default: 'pending' },
    attemptCount: { type: Number, default: 0, min: 0 },
    recoveryClosed: { type: Boolean, default: false },
    resendMessageId: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { timestamps: true, strict: true },
);

moderationAlertSchema.index({ idempotencyKey: 1 }, { unique: true });

export default mongoose.model('ModerationAlert', moderationAlertSchema);
