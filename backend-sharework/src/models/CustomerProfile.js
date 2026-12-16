import mongoose from 'mongoose';

const customerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    companyName: { type: String, trim: true },
    companySize: {
      type: String,
      enum: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'],
    },
    gstNumber: { type: String, trim: true },
    bio: { type: String, trim: true, maxlength: 500 },
    totalSpent: { type: Number, default: 0 },
    projectsCount: { type: Number, default: 0 },
    preferredCategories: [{ type: String, trim: true }],
    country: { type: String, trim: true, maxlength: 56, default: '' },
  },
  { timestamps: true, strict: true },
);

export default mongoose.model('CustomerProfile', customerProfileSchema);
