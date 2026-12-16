import mongoose from 'mongoose';

export const STORED_FILE_KINDS = Object.freeze([
  'portfolio',
  'deliverable',
  'attachment',
  'change_proposal',
  'gallery_thumbnail',
  'avatar',
  'resume',
]);

const storedFileSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: STORED_FILE_KINDS,
      required: true,
      index: true,
    },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', index: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', index: true },
    gigId: { type: mongoose.Schema.Types.ObjectId, ref: 'Gig', index: true },
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    // S3 object key — set only when STORAGE_PROVIDER=s3.
    // Sparse unique index (below) allows multiple documents to omit this field.
    storageKey: { type: String, trim: true },
    // GridFS file ObjectId — set only when STORAGE_PROVIDER=mongodb.
    gridfsId: { type: mongoose.Schema.Types.ObjectId, index: true },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true, min: 0 },
  },
  { timestamps: true, strict: true },
);

storedFileSchema.index({ createdAt: 1 });
// Sparse so documents without a storageKey (GridFS files) are not indexed;
// unique so no two S3-backed documents share the same key.
storedFileSchema.index({ storageKey: 1 }, { unique: true, sparse: true });

export default mongoose.model('StoredFile', storedFileSchema);
