import mongoose from 'mongoose';

const gatewayOrderSchema = new mongoose.Schema(
  {
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
      index: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    gateway: { type: String, enum: ['razorpay'], required: true },
    merchantOrderId: { type: String, required: true, unique: true, trim: true },
    idempotencyKey: { type: String, required: true, unique: true, trim: true },
    /** Immutable project price in paise at order creation. Later project edits must not change this. */
    fixedPricePaise: { type: Number, min: 0 },
    /** Immutable ₹ customer platform fee in paise at order creation. */
    platformFeePaise: { type: Number, min: 0 },
    /** Immutable collection amount in paise: fixed price plus platform fee. */
    amountPaise: { type: Number, required: true, min: 100 },
    currency: { type: String, enum: ['INR'], required: true },
    state: {
      type: String,
      enum: ['open', 'paid', 'closed', 'reconciliation_required', 'reconciled', 'create_uncertain'],
      required: true,
    },
    /** Razorpay order id (`order_...`). Not the legacy Project.razorpayOrderId field. */
    razorpayOrderId: { type: String, trim: true },
    razorpayPaymentId: { type: String, trim: true },
    razorpayMode: { type: String, enum: ['test', 'live'] },
  },
  { timestamps: true, strict: true },
);

gatewayOrderSchema.pre('save', function freezeSnapshot() {
  if (this.isNew) {
    return;
  }
  const frozen = ['fixedPricePaise', 'platformFeePaise', 'amountPaise', 'currency', 'customerId', 'projectId'];
  if (frozen.some((field) => this.isModified(field))) {
    throw new Error('Gateway order snapshot is immutable');
  }
});

gatewayOrderSchema.index(
  { razorpayOrderId: 1 },
  { unique: true, sparse: true, name: 'razorpay_order_id_unique' },
);

gatewayOrderSchema.index(
  { projectId: 1 },
  {
    unique: true,
    partialFilterExpression: { state: 'open' },
    name: 'one_open_gateway_order',
  },
);

gatewayOrderSchema.index(
  { projectId: 1 },
  {
    unique: true,
    partialFilterExpression: { state: { $in: ['open', 'create_uncertain'] } },
    name: 'one_unsettled_gateway_order',
  },
);

export default mongoose.model('GatewayOrder', gatewayOrderSchema);
