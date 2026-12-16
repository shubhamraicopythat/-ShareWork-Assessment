import mongoose from 'mongoose';
import { HOURLY_HIRING_STATUSES, HOURLY_TIME_ENTRY_STATUSES } from '../constants/schemaEnums.js';

const timeEntrySchema = new mongoose.Schema(
  {
    hours: { type: Number, required: true, min: 0.25, max: 24 },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    workedOn: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: HOURLY_TIME_ENTRY_STATUSES,
      default: 'pending',
      index: true,
    },
    submittedAt: { type: Date, default: Date.now },
    decidedAt: { type: Date },
  },
  { _id: true },
);

/**
 * An hourly engagement requested from a provider's public pricing. It is separate
 * from Project on purpose: project creation, agreements and escrow keep their
 * existing behavior, and no money is charged from this record. The hourly rate is
 * copied here so later rate changes never rewrite an existing request.
 */
const hourlyHiringRequestSchema = new mongoose.Schema(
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
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation' },
    engagementType: {
      type: String,
      enum: ['hourly'],
      required: true,
      default: 'hourly',
    },
    /** Snapshot of the provider's hourly rate at request time. */
    hourlyRate: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['INR'], required: true, default: 'INR' },
    estimatedHours: { type: Number, required: true, min: 0.5, max: 1000 },
    /** Estimate only: hourly rate x estimated hours. Never charged automatically. */
    estimatedTotal: { type: Number, required: true, min: 0 },
    workDescription: { type: String, required: true, trim: true, maxlength: 3000 },
    expectedDuration: { type: String, required: true, trim: true, maxlength: 60 },
    status: {
      type: String,
      enum: HOURLY_HIRING_STATUSES,
      default: 'pending',
      index: true,
    },
    timeEntries: { type: [timeEntrySchema], default: [] },
    respondedAt: { type: Date },
  },
  { timestamps: true, strict: true },
);

hourlyHiringRequestSchema.index({ providerId: 1, createdAt: -1, _id: -1 });
hourlyHiringRequestSchema.index({ customerId: 1, createdAt: -1, _id: -1 });

export default mongoose.model('HourlyHiringRequest', hourlyHiringRequestSchema);
