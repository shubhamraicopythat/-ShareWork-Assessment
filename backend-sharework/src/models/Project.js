import mongoose from 'mongoose';
import {
  AGREEMENT_ADDON_KINDS,
  DELIVERABLE_STATUSES,
  PROJECT_ESCROW_STATUSES,
  PROJECT_STATUSES,
} from '../constants/schemaEnums.js';

const projectEscrowSchema = new mongoose.Schema(
  {
    amount: { type: Number },
    feePercent: { type: Number, default: 10 },
    fee: { type: Number },
    gstPercent: { type: Number, default: 18 },
    gst: { type: Number },
    net: { type: Number },
    status: { type: String, enum: PROJECT_ESCROW_STATUSES, default: 'pending' },
    fundedAt: { type: Date },
    releasedAt: { type: Date },
  },
  { _id: false },
);

const deliverableHistorySchema = new mongoose.Schema(
  {
    files: [
      {
        fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
        originalName: { type: String, trim: true },
        mimeType: { type: String, trim: true },
        size: { type: Number, min: 0 },
      },
    ],
    message: { type: String, trim: true },
    submittedAt: { type: Date, default: Date.now },
    status: { type: String, enum: DELIVERABLE_STATUSES, default: 'submitted' },
  },
  { _id: false },
);

/** Approved agreement add-ons are copied onto the project so the price breakdown survives. */
const projectAddonSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: AGREEMENT_ADDON_KINDS, default: 'catalog' },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    price: { type: Number, required: true, min: 0 },
    priceUnit: { type: String, default: 'one-time' },
    quantity: { type: Number, default: 1, min: 1 },
  },
  { _id: false },
);

const projectSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    gigId: { type: mongoose.Schema.Types.ObjectId, ref: 'Gig' },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    title: { type: String, required: true, trim: true },
    scope: { type: String, required: true, trim: true },
    deliverables: [{ type: String, required: true, trim: true }],
    /** Base agreement price before add-ons. */
    basePrice: { type: Number },
    /** Total charged: base price plus approved add-ons. */
    fixedPrice: { type: Number, required: true },
    addons: { type: [projectAddonSchema], default: undefined },
    timelineDays: { type: Number, required: true },
    revisionsAllowed: { type: Number, default: 2 },
    revisionsUsed: { type: Number, default: 0 },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'discussion',
      index: true,
    },
    progress: { type: Number, min: 0, max: 100, default: 0 },
    escrow: { type: projectEscrowSchema, default: () => ({}) },
    deliverablesHistory: [deliverableHistorySchema],
    deadline: { type: Date, required: true, index: true },
    approvedAt: { type: Date },
    completedAt: { type: Date },
    agreementNumber: { type: Number, default: 1 },
    agreementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    /** Legacy order id from the removed checkout provider. Preserved for old projects. Current code does not write it. */
    razorpayOrderId: { type: String, trim: true },
    /** Set when the provider starts work after escrow is locked. */
    workStartedAt: { type: Date },
    /** Merchant order id for the current Razorpay funding attempt. */
    gatewayOrderId: { type: String, trim: true },
  },
  { timestamps: true, strict: true },
);

projectSchema.index(
  { gatewayOrderId: 1 },
  { unique: true, sparse: true, name: 'gateway_order_id_unique' },
);

export default mongoose.model('Project', projectSchema);
