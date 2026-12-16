import mongoose from 'mongoose';
import { LEAKAGE_ACTIONS, LEAKAGE_DETECTED_TYPES } from '../constants/schemaEnums.js';

const leakageLogSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    detectedType: { type: String, enum: LEAKAGE_DETECTED_TYPES },
    reasonCode: { type: String, trim: true, maxlength: 40, default: '' },
    content: { type: String, trim: true, default: '' },
    maskedContent: { type: String, trim: true },
    action: { type: String, enum: LEAKAGE_ACTIONS, default: 'blocked' },
    deliveryBlocked: { type: Boolean, default: false },
    accountBlocked: { type: Boolean, default: false },
    source: { type: String, enum: ['automatic', 'admin'], default: 'automatic' },
    incidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ModerationIncident' },
    violationType: { type: String, trim: true, maxlength: 64, default: '' },
    ruleId: { type: String, trim: true, maxlength: 64, default: '' },
    confidence: { type: String, enum: ['high', 'low', 'none', ''], default: '' },
    actorRole: { type: String, trim: true, maxlength: 20, default: '' },
    eventKey: { type: String, trim: true, maxlength: 64 },
  },
  { timestamps: true, strict: true },
);

leakageLogSchema.index({ conversationId: 1, createdAt: -1 });
leakageLogSchema.index({ incidentId: 1, createdAt: 1 });
leakageLogSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

export default mongoose.model('LeakageLog', leakageLogSchema);
