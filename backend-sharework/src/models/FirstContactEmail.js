import mongoose from 'mongoose';

const FIRST_CONTACT_STATUSES = Object.freeze(['pending', 'sent', 'failed', 'unknown']);

const firstContactEmailSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
    },
    status: {
      type: String,
      enum: FIRST_CONTACT_STATUSES,
      required: true,
      default: 'pending',
    },
    idempotencyKey: { type: String, required: true },
    providerMessageId: { type: String, default: '' },
    attemptCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    claimedAt: { type: Date, required: true },
    recoveryClosed: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);

firstContactEmailSchema.index({ customerId: 1, providerId: 1 }, { unique: true });

export default mongoose.model('FirstContactEmail', firstContactEmailSchema);
