import mongoose from 'mongoose';
import {
  EXPERIENCE_LEVELS,
  ONLINE_STATUSES,
  WEEKLY_DAYS,
} from '../constants/schemaEnums.js';
import {
  TALENT_AVAILABILITY_STATUSES,
  TALENT_EMPLOYMENT_PREFERENCES,
} from '../constants/talent.js';

const weeklyDaySchema = new mongoose.Schema(
  {
    day: { type: String, enum: WEEKLY_DAYS, required: true },
    enabled: { type: Boolean, default: true },
    start: { type: String, default: '09:00' },
    end: { type: String, default: '18:00' },
  },
  { _id: false },
);

const portfolioItemSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true },
    images: [{ type: String, trim: true }],
    link: { type: String, trim: true },
    description: { type: String, trim: true },
  },
  { _id: false },
);

const certificationSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, maxlength: 120, required: true },
    issuer: { type: String, trim: true, maxlength: 120 },
    year: { type: String, trim: true, maxlength: 4 },
  },
  { _id: false },
);

const educationSchema = new mongoose.Schema(
  {
    degree: { type: String, trim: true, maxlength: 120, required: true },
    institution: { type: String, trim: true, maxlength: 120 },
    year: { type: String, trim: true, maxlength: 4 },
  },
  { _id: false },
);

// Optional work history for Hire Tech Talent candidates.
const experienceSchema = new mongoose.Schema(
  {
    role: { type: String, trim: true, maxlength: 120, required: true },
    company: { type: String, trim: true, maxlength: 120, default: '' },
    period: { type: String, trim: true, maxlength: 60, default: '' },
    description: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false },
);

// Engagement pricing. Project pricing keeps living on startingPrice and gigs;
// hourly pricing is an additional model available to every category.
const hourlyPricingSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    rate: { type: Number, min: 0, max: 1000000, default: 0 },
    currency: { type: String, trim: true, default: 'INR' },
  },
  { _id: false },
);

// Influencer Marketing profile: social accounts, deliverable pricing and reach.
const influencerPlatformSchema = new mongoose.Schema(
  {
    platform: { type: String, trim: true, maxlength: 40, default: '' },
    handle: { type: String, trim: true, maxlength: 80, default: '' },
    followers: { type: Number, min: 0, max: 1000000000, default: 0 },
  },
  { _id: false },
);

const influencerPricingSchema = new mongoose.Schema(
  {
    post: { type: Number, min: 0, max: 100000000, default: 0 },
    reel: { type: Number, min: 0, max: 100000000, default: 0 },
    story: { type: Number, min: 0, max: 100000000, default: 0 },
    ugc: { type: Number, min: 0, max: 100000000, default: 0 },
    live: { type: Number, min: 0, max: 100000000, default: 0 },
  },
  { _id: false },
);

const influencerProfileSchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: false },
    platforms: { type: [influencerPlatformSchema], default: [] },
    niche: { type: [String], trim: true, default: [] },
    pricing: { type: influencerPricingSchema, default: () => ({}) },
    barter: { type: Boolean, default: false },
    barterPreferences: { type: String, trim: true, maxlength: 500, default: '' },
    engagementRate: { type: Number, min: 0, max: 100, default: 0 },
    avgReelViews: { type: Number, min: 0, max: 1000000000, default: 0 },
    brandCollaborations: { type: String, trim: true, maxlength: 2000, default: '' },
  },
  { _id: false },
);

// Resume metadata only; the PDF itself lives in the configured file store.
const resumeSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoredFile', required: true },
    originalName: { type: String, trim: true, maxlength: 255, default: 'resume.pdf' },
    mimeType: { type: String, trim: true, default: 'application/pdf' },
    size: { type: Number, min: 0, default: 0 },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const providerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 80 },
    // Where the provider is based, shown next to their name on the search card.
    location: { type: String, trim: true, maxlength: 60, default: '' },
    bio: { type: String, trim: true, maxlength: 1000 },
    skills: [{ type: String, trim: true }],
    certifications: [certificationSchema],
    education: [educationSchema],
    experience: [experienceSchema],
    subCategories: { type: [{ type: String, trim: true, maxlength: 30 }], default: [] },
    categories: {
      type: [{ type: String, trim: true, maxlength: 40, required: true }],
      validate: {
        validator: (value) => Array.isArray(value) && value.length >= 1,
        message: 'at least one category is required',
      },
    },
    experienceLevel: {
      type: String,
      enum: EXPERIENCE_LEVELS,
      default: 'intermediate',
    },
    languages: [{ type: String, trim: true }],
    portfolio: [portfolioItemSchema],
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviewsCount: { type: Number, default: 0 },
    totalEarnings: { type: Number, default: 0 },
    completedProjects: { type: Number, default: 0 },
    responseTime: { type: Number, default: 0 },
    startingPrice: { type: Number, required: true, min: 99 },
    hourlyPricing: { type: hourlyPricingSchema, default: () => ({}) },
    /** Existing project hiring stays on by default for every current account. */
    projectPricingEnabled: { type: Boolean, default: true },
    isAvailable: { type: Boolean, default: true },
    availability: {
      onlineStatus: { type: String, enum: ONLINE_STATUSES, default: 'offline' },
      weeklySchedule: [weeklyDaySchema],
      vacationMode: {
        enabled: { type: Boolean, default: false },
        startDate: { type: Date },
        endDate: { type: Date },
      },
      capacityAvailable: { type: Number, default: 3, min: 0 },
    },
    // Talent-category fields. They stay empty for regular service providers.
    yearsOfExperience: { type: Number, min: 0, max: 60 },
    employmentPreference: { type: String, enum: TALENT_EMPLOYMENT_PREFERENCES },
    availabilityStatus: { type: String, enum: TALENT_AVAILABILITY_STATUSES },
    expectedSalary: { type: Number, min: 0, max: 100000000 },
    portfolioUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    githubUrl: { type: String, trim: true, maxlength: 2048, default: '' },
    // Hire Tech Talent extras.
    aiSkills: { type: [String], trim: true, default: [] },
    startupReady: { type: Boolean, default: false },
    laidOff: { type: Boolean, default: false },
    currentCompany: { type: String, trim: true, maxlength: 120, default: '' },
    currentDesignation: { type: String, trim: true, maxlength: 120, default: '' },
    pastCompanies: { type: [String], trim: true, default: [] },
    noticePeriod: { type: String, trim: true, maxlength: 60, default: '' },
    workMode: { type: String, trim: true, maxlength: 30, default: '' },
    preferredCities: { type: [String], trim: true, default: [] },
    openToRelocate: { type: Boolean, default: false },
    // Influencer Marketing profile.
    influencer: { type: influencerProfileSchema, default: () => ({}) },
    resume: { type: resumeSchema, default: undefined },
  },
  { timestamps: true, strict: true },
);

providerProfileSchema.index({ categories: 1, rating: -1 });

export default mongoose.model('ProviderProfile', providerProfileSchema);
