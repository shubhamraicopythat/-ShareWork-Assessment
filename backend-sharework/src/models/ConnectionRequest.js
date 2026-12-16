import mongoose from 'mongoose';

export const CONNECTION_REQUEST_STATUSES = Object.freeze([
  'pending',
  'connecting',
  'connected',
  'failed',
]);

export const OPEN_CONNECTION_REQUEST_STATUSES = Object.freeze(['pending', 'connecting']);

const AVAILABILITY_SNAPSHOTS = Object.freeze(['online', 'offline', 'busy', 'unknown']);
const ROUTING_VALUES = Object.freeze([
  'provider_online',
  'provider_unavailable',
  'presence_unknown',
]);
const CUSTOMER_EVENTS = Object.freeze(['customer_confirmation', 'customer_pending']);
const HISTORY_SOURCES = Object.freeze(['system', 'admin']);

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: CONNECTION_REQUEST_STATUSES, required: true },
    at: { type: Date, required: true },
    source: { type: String, enum: HISTORY_SOURCES, required: true },
    reason: { type: String, trim: true, maxlength: 300, default: '' },
  },
  { _id: false },
);

const connectionRequestSchema = new mongoose.Schema(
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
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation' },
    serviceName: { type: String, trim: true, maxlength: 120, default: '' },
    status: {
      type: String,
      enum: CONNECTION_REQUEST_STATUSES,
      required: true,
      index: true,
    },
    initialStatus: {
      type: String,
      enum: CONNECTION_REQUEST_STATUSES,
      required: true,
    },
    availabilitySnapshot: {
      type: String,
      enum: AVAILABILITY_SNAPSHOTS,
      required: true,
    },
    routing: { type: String, enum: ROUTING_VALUES, required: true },
    customerEvent: { type: String, enum: CUSTOMER_EVENTS, required: true },
    failureReason: { type: String, trim: true, maxlength: 300, default: '' },
    statusHistory: { type: [historySchema], default: [] },
    connectedAt: { type: Date },
    failedAt: { type: Date },
  },
  { timestamps: true, strict: true },
);

connectionRequestSchema.index(
  { customerId: 1, providerId: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['pending', 'connecting'] } },
    name: 'one_open_connection_request_per_pair',
  },
);
connectionRequestSchema.index({ createdAt: -1, _id: -1 });
connectionRequestSchema.index({ status: 1, createdAt: -1, _id: -1 });

export default mongoose.model('ConnectionRequest', connectionRequestSchema);
