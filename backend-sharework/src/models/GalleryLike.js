import mongoose from 'mongoose';

const galleryLikeSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'GalleryProject',
      required: true,
    },
  },
  { timestamps: true, strict: true },
);

// One customer can like a project only once. Repeated or concurrent requests
// hit this constraint instead of creating duplicate rows.
galleryLikeSchema.index({ customerId: 1, projectId: 1 }, { unique: true, name: 'gallery_like_unique' });
galleryLikeSchema.index({ projectId: 1, createdAt: -1 });
galleryLikeSchema.index({ customerId: 1, createdAt: -1 });

export default mongoose.model('GalleryLike', galleryLikeSchema);
