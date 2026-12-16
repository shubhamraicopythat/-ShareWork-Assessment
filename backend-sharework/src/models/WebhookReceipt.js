import mongoose from 'mongoose';

const webhookReceiptSchema = new mongoose.Schema(
  {
    dedupeKey: { type: String, required: true, unique: true },
    eventType: { type: String, trim: true },
    merchantOrderId: { type: String, trim: true },
    state: { type: String, enum: ['processing', 'done', 'failed'], required: true },
    outcome: { type: String, trim: true },
  },
  { timestamps: true, strict: true },
);

export default mongoose.model('WebhookReceipt', webhookReceiptSchema);
