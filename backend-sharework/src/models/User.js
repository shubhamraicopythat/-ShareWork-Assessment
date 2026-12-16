import mongoose from 'mongoose';
import { PROVIDER_APPROVAL_STATUSES } from '../constants/providerApproval.js';
import { USER_ROLES } from '../constants/roles.js';

const onboardingText = { type: String, trim: true, default: '' };

const onboardingCertificationSchema = new mongoose.Schema(
  {
    name: { ...onboardingText, maxlength: 120 },
    issuer: { ...onboardingText, maxlength: 120 },
    year: { ...onboardingText, maxlength: 4 },
  },
  { _id: false },
);

const onboardingEducationSchema = new mongoose.Schema(
  {
    degree: { ...onboardingText, maxlength: 120 },
    institution: { ...onboardingText, maxlength: 120 },
    year: { ...onboardingText, maxlength: 4 },
  },
  { _id: false },
);

const onboardingExperienceSchema = new mongoose.Schema(
  {
    role: { ...onboardingText, maxlength: 120 },
    company: { ...onboardingText, maxlength: 120 },
    period: { ...onboardingText, maxlength: 60 },
    description: { ...onboardingText, maxlength: 500 },
  },
  { _id: false },
);

const providerOnboardingDraftSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      enum: ['service', 'profile', 'credentials', 'pricing', 'performance', 'resume'],
      default: 'service',
    },
    name: { ...onboardingText, maxlength: 60 },
    phone: onboardingText,
    phoneCountry: { ...onboardingText, maxlength: 2 },
    location: { ...onboardingText, maxlength: 60 },
    categories: { type: [String], default: [] },
    subCategories: { type: [String], default: [] },
    title: { ...onboardingText, maxlength: 80 },
    bio: { ...onboardingText, maxlength: 1000 },
    skills: { type: [String], default: [] },
    yearsOfExperience: { type: Number, min: 0, max: 60 },
    portfolioUrl: { ...onboardingText, maxlength: 2048 },
    githubUrl: { ...onboardingText, maxlength: 2048 },
    certifications: { type: [onboardingCertificationSchema], default: [] },
    education: { type: [onboardingEducationSchema], default: [] },
    experience: { type: [onboardingExperienceSchema], default: [] },
    hourlyEnabled: { type: Boolean, default: false },
    hourlyRate: { type: Number, min: 0, max: 1000000, default: 0 },
    projectEnabled: { type: Boolean, default: false },
    /** Range-priced categories: the price the provider typed in the pricing step. */
    startingPrice: { type: Number, min: 0, max: 1000000 },
    languages: { type: [String], default: [] },
    // Hire Tech Talent extras.
    aiSkills: { type: [String], default: [] },
    startupReady: { type: Boolean, default: false },
    laidOff: { type: Boolean, default: false },
    currentCompany: { ...onboardingText, maxlength: 120 },
    currentDesignation: { ...onboardingText, maxlength: 120 },
    pastCompanies: { type: [String], default: [] },
    noticePeriod: { ...onboardingText, maxlength: 60 },
    workMode: { ...onboardingText, maxlength: 30 },
    preferredCities: { type: [String], default: [] },
    openToRelocate: { type: Boolean, default: false },
    // Influencers Marketing profile (platforms, pricing, performance).
    influencer: { type: mongoose.Schema.Types.Mixed },
    employmentPreference: onboardingText,
    availabilityStatus: onboardingText,
    expectedSalary: { type: Number, min: 0, max: 100000000 },
    avatarFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
    resumeFileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile' },
    updatedAt: { type: Date },
  },
  { _id: false },
);

const hideSensitive = (_doc, ret) => {
  delete ret.passwordHash;
  delete ret.otp;
  delete ret.otpExpiry;
  delete ret.otpAttempts;
  delete ret.otpLastSentAt;
  delete ret.otpResendCount;
  delete ret.otpResendWindowStart;
  delete ret.resetOtp;
  delete ret.resetOtpExpiry;
  delete ret.resetOtpAttempts;
  delete ret.resetOtpLastSentAt;
  delete ret.resetOtpResendCount;
  delete ret.resetOtpResendWindowStart;
  delete ret.providerOnboardingDraft;
  return ret;
};

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    // Unique only when a phone is present. The legacy unique index on this field
    // still allows just one missing phone until it is replaced. See docs/validation.md.
    phone: { type: String, trim: true },
    // Absent for Google-only customers. Password login rejects a missing hash.
    passwordHash: { type: String, select: false },
    // Present only after a customer Google link. Never stored as null or ''.
    googleId: {
      type: String,
      trim: true,
      set(value) {
        if (value == null) return undefined;
        const trimmed = String(value).trim();
        return trimmed || undefined;
      },
    },
    role: { type: String, enum: USER_ROLES, required: true, index: true },
    avatar: { type: String, default: '' },
    isVerified: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
    otp: { type: String, select: false },
    otpExpiry: { type: Date, select: false },
    otpAttempts: { type: Number, select: false },
    otpLastSentAt: { type: Date, select: false },
    otpResendCount: { type: Number, select: false },
    otpResendWindowStart: { type: Date, select: false },
    resetOtp: { type: String, select: false },
    resetOtpExpiry: { type: Date, select: false },
    resetOtpAttempts: { type: Number, select: false },
    resetOtpLastSentAt: { type: Date, select: false },
    resetOtpResendCount: { type: Number, select: false },
    resetOtpResendWindowStart: { type: Date, select: false },
    isBanned: { type: Boolean, default: false },
    bannedReason: { type: String, trim: true },
    moderationStatus: {
      type: String,
      enum: ['active', 'temporary_hold', 'permanent_block'],
      default: 'active',
    },
    moderationReason: { type: String, trim: true, default: '' },
    moderationHoldIncidentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ModerationIncident' }],
    moderationPermanentIncidentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ModerationIncident' },
    // Provider-only. No default: a missing value keeps the pre-approval visibility rules.
    providerApprovalStatus: { type: String, enum: PROVIDER_APPROVAL_STATUSES },
    providerRejectionReason: { type: String, trim: true, maxlength: 500 },
    providerReviewGeneration: { type: Number, min: 1 },
    // Bumps only when an admin applies a profile change request. Missing means 0.
    providerProfileRevision: { type: Number, min: 0 },
    // Keys of status notices (success/error banners, notifications) the user cut.
    // Stored on the user so a dismissal survives signing out and back in.
    dismissedNotices: [{ type: String, trim: true, maxlength: 120 }],
    // Answers collected after the provider account exists and before the profile does.
    providerOnboardingDraft: { type: providerOnboardingDraftSchema },
  },
  { timestamps: true, strict: true },
);

userSchema.index(
  { phone: 1 },
  {
    unique: true,
    partialFilterExpression: { phone: { $type: 'string', $gt: '' } },
    name: 'phone_unique_present',
  },
);

// Sparse unique: documents that omit googleId are not indexed, so existing
// password accounts stay valid. Mongoose builds this on connect (autoIndex).
userSchema.index({ googleId: 1 }, { unique: true, sparse: true, name: 'googleId_1' });

userSchema.pre('save', function omitEmptyGoogleId() {
  if (this.googleId == null || String(this.googleId).trim() === '') {
    this.googleId = undefined;
  }
});

userSchema.set('toJSON', { transform: hideSensitive });
userSchema.set('toObject', { transform: hideSensitive });

export default mongoose.model('User', userSchema);
