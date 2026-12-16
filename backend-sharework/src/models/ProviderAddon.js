import mongoose from 'mongoose';
import { ADDON_PRICE_UNITS } from '../constants/addonCatalog.js';

const providerAddonSchema = new mongoose.Schema(
  {
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    /** Set when this offering comes from the admin catalog; names and prices then follow it. */
    catalogId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AddonCatalog',
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    price: { type: Number, required: true, min: 0, max: 1_000_000 },
    priceUnit: { type: String, enum: ADDON_PRICE_UNITS, default: 'one-time' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, strict: true },
);

providerAddonSchema.index({ providerId: 1, category: 1, isActive: 1 });
providerAddonSchema.index(
  { providerId: 1, catalogId: 1 },
  { unique: true, partialFilterExpression: { catalogId: { $exists: true } }, name: 'one_provider_row_per_catalog_addon' },
);

export default mongoose.model('ProviderAddon', providerAddonSchema);
