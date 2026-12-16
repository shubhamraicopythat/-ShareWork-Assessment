import mongoose from 'mongoose';
import { ESCROW_STATUSES } from '../constants/schemaEnums.js';

const escrowSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      unique: true,
    },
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
    amount: { type: Number, required: true },
    fee: { type: Number },
    gst: { type: Number },
    net: { type: Number },
    status: { type: String, enum: ESCROW_STATUSES, default: 'locked' },
    lockedAt: { type: Date, default: Date.now },
    releaseAt: { type: Date },
    disputeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute' },
    /** False only while a new funding attempt still needs ledger, counters, and notices. Missing means historical and already final. */
    fundingFinalized: { type: Boolean },
    countersApplied: { type: Boolean },
    /** Set while a refund or release is in progress so the other outcome cannot also succeed. */
    settlementClaim: { type: String, enum: ['refund', 'release'] },
  },
  { timestamps: true, strict: true },
);

export default mongoose.model('Escrow', escrowSchema);
