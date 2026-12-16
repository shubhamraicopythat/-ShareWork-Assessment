import mongoose from 'mongoose';

const gatewayRefundSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    kind: { type: String, enum: ['full', 'split', 'reconcile'], required: true },
    gateway: { type: String, enum: ['razorpay'], required: true },
    merchantOrderId: { type: String, required: true, trim: true },
    merchantRefundId: { type: String, required: true, unique: true, trim: true },
    idempotencyKey: { type: String, required: true, unique: true, trim: true },
    amountPaise: { type: Number, required: true, min: 1 },
    gatewayStatus: { type: String, enum: ['pending', 'success', 'failed'], required: true },
    providerStatus: { type: String, trim: true },
    razorpayRefundId: { type: String, trim: true },
    disputeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispute' },
    ledgerApplied: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);

gatewayRefundSchema.index(
  { projectId: 1, kind: 1 },
  {
    unique: true,
    partialFilterExpression: { gatewayStatus: { $in: ['pending', 'success'] } },
    name: 'one_active_gateway_refund',
  },
);

export default mongoose.model('GatewayRefund', gatewayRefundSchema);
