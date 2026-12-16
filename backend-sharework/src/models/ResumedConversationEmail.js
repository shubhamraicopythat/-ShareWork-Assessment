import mongoose from 'mongoose';

const RESUMED_CONVERSATION_STATUSES = Object.freeze(['pending', 'sent', 'failed', 'unknown']);

const resumedConversationEmailSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    anchorMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
    },
    triggerMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Message',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: RESUMED_CONVERSATION_STATUSES,
      required: true,
      default: 'pending',
    },
    idempotencyKey: { type: String, required: true },
    resendMessageId: { type: String, default: '' },
    attemptCount: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    claimedAt: { type: Date, required: true },
    recoveryClosed: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);

resumedConversationEmailSchema.index({ conversationId: 1, anchorMessageId: 1 }, { unique: true });
resumedConversationEmailSchema.index({ idempotencyKey: 1 }, { unique: true });
resumedConversationEmailSchema.index({ recoveryClosed: 1, status: 1, claimedAt: 1 });

export default mongoose.model('ResumedConversationEmail', resumedConversationEmailSchema);
