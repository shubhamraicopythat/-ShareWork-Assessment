import mongoose from 'mongoose';
import {
  AGREEMENT_ADDON_KINDS,
  AGREEMENT_ADDON_STATUSES,
  AGREEMENT_STATUSES,
  DELIVERABLE_STATUSES,
  MESSAGE_ESCROW_STATUSES,
  MESSAGE_TYPES,
} from '../constants/schemaEnums.js';

/** One add-on requested against an agreement (from the provider catalog or customer-proposed). */
const agreementAddonSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: AGREEMENT_ADDON_KINDS, default: 'catalog' },
    addonId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProviderAddon' },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    price: { type: Number, required: true, min: 0 },
    priceUnit: { type: String, default: 'one-time' },
    quantity: { type: Number, default: 1, min: 1, max: 50 },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: AGREEMENT_ADDON_STATUSES, default: 'requested' },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    decisionNote: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: true },
);

const agreementDataSchema = new mongoose.Schema(
  {
    agreementNumber: { type: Number, default: 1 },
    title: { type: String, trim: true },
    scope: { type: String, trim: true },
    deliverables: [{ type: String, trim: true }],
    fixedPrice: { type: Number },
    addons: { type: [agreementAddonSchema], default: undefined },
    /** Sum of (price x quantity) over approved add-ons. Kept in sync by the add-on service. */
    addonTotal: { type: Number, default: 0 },
    /** fixedPrice + addonTotal. This is the amount escrow funds and the project stores. */
    totalPrice: { type: Number },
    timelineDays: { type: Number },
    revisions: { type: Number },
    terms: { type: String, trim: true },
    status: { type: String, enum: AGREEMENT_STATUSES, default: 'pending' },
    approvedAt: { type: Date },
    rejectedAt: { type: Date },
    completedAt: { type: Date },
    cancelledAt: { type: Date },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  },
  { _id: false },
);

const deliverableDataSchema = new mongoose.Schema(
  {
    files: [{ type: String, trim: true }],
    message: { type: String, trim: true },
    status: { type: String, enum: DELIVERABLE_STATUSES, default: 'submitted' },
  },
  { _id: false },
);

const escrowDataSchema = new mongoose.Schema(
  {
    amount: { type: Number },
    status: { type: String, enum: MESSAGE_ESCROW_STATUSES, default: 'locked' },
    transactionId: { type: String, trim: true },
  },
  { _id: false },
);

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: { type: String, enum: MESSAGE_TYPES, default: 'text' },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
    fileName: { type: String, trim: true },
    fileMimeType: { type: String, trim: true },
    fileSize: { type: Number, min: 0 },
    agreementData: { type: agreementDataSchema, default: undefined },
    deliverableData: { type: deliverableDataSchema, default: undefined },
    escrowData: { type: escrowDataSchema, default: undefined },
    agreementId: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    agreementNumber: { type: Number },
    isMasked: { type: Boolean, default: false },
  },
  { timestamps: true, strict: true },
);

messageSchema.index({ conversationId: 1, createdAt: 1 });
messageSchema.index({ conversationId: 1, type: 1, createdAt: 1 });

export default mongoose.model('Message', messageSchema);
