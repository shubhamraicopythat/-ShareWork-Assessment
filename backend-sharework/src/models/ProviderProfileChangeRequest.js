import mongoose from 'mongoose';

export const PROVIDER_CHANGE_STATUSES = Object.freeze([
  'draft',
  'pending',
  'changes_requested',
  'approved',
  'rejected',
  'applying',
]);

export const OPEN_PROVIDER_CHANGE_STATUSES = Object.freeze([
  'pending',
  'changes_requested',
  'applying',
]);

const historySchema = new mongoose.Schema(
  {
    generation: { type: Number, required: true, min: 1 },
    action: {
      type: String,
      enum: ['submitted', 'approved', 'rejected', 'changes_requested'],
      required: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    summary: { type: mongoose.Schema.Types.Mixed, default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const providerProfileChangeRequestSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    generation: { type: Number, required: true, min: 1, default: 1 },
    baseRevision: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: PROVIDER_CHANGE_STATUSES,
      required: true,
      default: 'pending',
      index: true,
    },
    profile: { type: mongoose.Schema.Types.Mixed, default: undefined },
    availability: { type: mongoose.Schema.Types.Mixed, default: undefined },
    gigs: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    addons: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    reviewReason: { type: String, trim: true, maxlength: 500, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    submittedAt: { type: Date, default: Date.now },
    appliedAt: { type: Date },
    // claimed: snapshot is durable and live writes have not started.
    // writing: live writes may be partial. Recovery must restore the snapshot.
    applyPhase: { type: String, enum: ['claimed', 'writing'] },
    recoverySnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true, strict: true },
);

providerProfileChangeRequestSchema.index(
  { providerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: [...OPEN_PROVIDER_CHANGE_STATUSES] } },
    name: 'one_open_provider_change',
  },
);

providerProfileChangeRequestSchema.index({ status: 1, submittedAt: -1, _id: -1 });

export default mongoose.model('ProviderProfileChangeRequest', providerProfileChangeRequestSchema);
