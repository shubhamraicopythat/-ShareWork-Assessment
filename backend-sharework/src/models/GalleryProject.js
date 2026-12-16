import mongoose from 'mongoose';
import { GALLERY_PROJECT_STATUSES } from '../constants/schemaEnums.js';

const galleryProjectSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    liveUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    thumbnailFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
    categories: {
      type: [{ type: String, trim: true, maxlength: 40, required: true }],
      validate: {
        validator: (value) => Array.isArray(value) && value.length >= 1,
        message: 'at least one category is required',
      },
    },
    // The public profile is read from this user; provider names and avatars are never stored here.
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: GALLERY_PROJECT_STATUSES,
      default: 'unpublished',
    },
    featured: { type: Boolean, default: false },
    displayOrder: { type: Number, default: 0, min: 0, max: 10000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, strict: true },
);

// Gallery listing: published filter, featured first, then admin display order.
galleryProjectSchema.index({ status: 1, featured: -1, displayOrder: 1, createdAt: -1 });
// Category filter combined with publication status.
galleryProjectSchema.index({ status: 1, categories: 1, displayOrder: 1 });
// Provider filter and admin searches.
galleryProjectSchema.index({ providerId: 1, status: 1 });
galleryProjectSchema.index({ title: 1 });

export default mongoose.model('GalleryProject', galleryProjectSchema);
