import mongoose from 'mongoose';

const decisionSchema = new mongoose.Schema(
  {
    at: { type: Date, default: Date.now },
    action: { type: String, trim: true, maxlength: 80 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
);

const incidentSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    initiatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['open', 'pending_sanctions', 'resolved', 'exception'],
      default: 'open',
      index: true,
    },
    resolveAt: { type: Date, required: true, index: true },
    resolvedAt: { type: Date },
    outcome: { type: String, trim: true, maxlength: 80, default: 'pending' },
    customerOutcome: {
      type: String,
      enum: ['pending', 'permanent', 'restored'],
      default: 'pending',
    },
    providerOutcome: {
      type: String,
      enum: ['pending', 'permanent', 'restored'],
      default: 'pending',
    },
    exceptionReason: { type: String, trim: true, maxlength: 500, default: '' },
    holdNoticesQueued: { type: Boolean, default: false },
    leaseUntil: { type: Date },
    leaseToken: { type: String, trim: true, maxlength: 80, default: '' },
    decisionLog: { type: [decisionSchema], default: [] },
    pendingActions: { type: [mongoose.Schema.Types.Mixed], default: [] },
    notificationVersion: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true, strict: true },
);

incidentSchema.index(
  { conversationId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['open', 'pending_sanctions'] } },
  },
);
incidentSchema.index({ status: 1, resolveAt: 1 });

export default mongoose.model('ModerationIncident', incidentSchema);
