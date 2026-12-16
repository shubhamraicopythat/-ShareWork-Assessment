import mongoose from 'mongoose';
import { ADDON_PRICE_UNITS } from '../constants/addonCatalog.js';

/**
 * Admin-managed add-on catalog. One row per category offering. Providers turn
 * individual catalog rows on or off; their live ProviderAddon row is created
 * from the catalog, so agreements always copy the admin-approved price.
 */
const addonCatalogSchema = new mongoose.Schema(
  {
    category: { type: String, required: true, trim: true, maxlength: 40, index: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, trim: true, maxlength: 300, default: '' },
    price: { type: Number, required: true, min: 0, max: 1_000_000 },
    priceUnit: { type: String, enum: ADDON_PRICE_UNITS, default: 'one-time' },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true, strict: true },
);

addonCatalogSchema.index({ category: 1, name: 1 }, { unique: true });

export default mongoose.model('AddonCatalog', addonCatalogSchema);
