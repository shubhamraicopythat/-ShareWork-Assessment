import AddonCatalog from '../models/AddonCatalog.js';
import ProviderAddon from '../models/ProviderAddon.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { DEFAULT_ADDON_CATALOG, RETIRED_ADDON_CATALOG } from '../constants/addonCatalog.js';
import { AppError } from '../utils/AppError.js';
import { assertKnownCategory, ensureDefaultCategories } from './category.service.js';

const MAX_CATALOG_ROWS = 2_000;
let retiredPruned = false;

/**
 * Removes catalog rows that a newer per-category list replaced, and hides the
 * provider offerings that were copied from them. Runs once per process.
 */
const pruneRetiredCatalog = async () => {
  if (retiredPruned || RETIRED_ADDON_CATALOG.length === 0) {
    return;
  }
  retiredPruned = true;

  const retired = await AddonCatalog.find({
    $or: RETIRED_ADDON_CATALOG.map((item) => ({ category: item.category, name: item.name })),
  })
    .select('_id')
    .lean();
  if (retired.length === 0) {
    return;
  }

  const ids = retired.map((item) => item._id);
  await ProviderAddon.updateMany({ catalogId: { $in: ids } }, { $set: { isActive: false } });
  await AddonCatalog.deleteMany({ _id: { $in: ids } });
};

export const toSafeCatalogAddon = (addon) => {
  if (!addon) {
    return null;
  }

  return {
    id: String(addon._id),
    category: addon.category,
    name: addon.name,
    description: addon.description ?? '',
    price: addon.price,
    priceUnit: addon.priceUnit ?? 'one-time',
    isActive: addon.isActive !== false,
    sortOrder: addon.sortOrder ?? 0,
    createdAt: addon.createdAt,
    updatedAt: addon.updatedAt,
  };
};

/**
 * Seeds the fixed catalog once per database. Follows the ensureDefaultCategories
 * pattern: read the existing category/name pairs first and insert only missing rows,
 * so admin edits are never overwritten.
 */
export const ensureDefaultAddonCatalog = async () => {
  await ensureDefaultCategories();
  await pruneRetiredCatalog();
  const existing = await AddonCatalog.find({})
    .select('category name')
    .lean();
  if (existing.length >= MAX_CATALOG_ROWS) {
    return;
  }

  const have = new Set(existing.map((item) => `${item.category}\u0000${item.name}`));
  const orderByCategory = new Map();
  const missing = [];

  for (const item of DEFAULT_ADDON_CATALOG) {
    const nextOrder = (orderByCategory.get(item.category) ?? 0) + 1;
    orderByCategory.set(item.category, nextOrder);
    if (have.has(`${item.category}\u0000${item.name}`)) {
      continue;
    }
    missing.push({ ...item, sortOrder: nextOrder, isActive: true });
  }

  if (missing.length === 0) {
    return;
  }

  await AddonCatalog.insertMany(missing, { ordered: false }).catch((error) => {
    if (error?.code !== 11000) {
      throw error;
    }
  });
};

export const listCatalogAddons = async ({ category } = {}) => {
  await ensureDefaultAddonCatalog();
  const filter = category ? { category } : {};
  const addons = await AddonCatalog.find(filter)
    .sort({ category: 1, sortOrder: 1, name: 1, _id: 1 })
    .lean();

  return { addons: addons.map(toSafeCatalogAddon) };
};

const assertUniqueRow = (error) => {
  if (error?.code === 11000) {
    throw new AppError('An add-on with this name already exists in that category', HTTP_STATUS.CONFLICT);
  }
  throw error;
};

export const createCatalogAddon = async (payload) => {
  await ensureDefaultAddonCatalog();
  await assertKnownCategory(payload.category);

  const last = await AddonCatalog.findOne({ category: payload.category })
    .sort({ sortOrder: -1 })
    .select('sortOrder')
    .lean();

  try {
    const addon = await AddonCatalog.create({
      category: payload.category,
      name: payload.name,
      description: payload.description ?? '',
      price: payload.price,
      priceUnit: payload.priceUnit ?? 'one-time',
      sortOrder: (last?.sortOrder ?? 0) + 1,
      isActive: true,
    });
    return { addon: toSafeCatalogAddon(addon) };
  } catch (error) {
    return assertUniqueRow(error);
  }
};

export const updateCatalogAddon = async (addonId, payload) => {
  const addon = await AddonCatalog.findById(addonId);
  if (!addon) {
    throw new AppError('Add-on not found', HTTP_STATUS.NOT_FOUND);
  }

  if (payload.category !== undefined && payload.category !== addon.category) {
    await assertKnownCategory(payload.category);
    addon.category = payload.category;
  }
  if (payload.name !== undefined) addon.name = payload.name;
  if (payload.description !== undefined) addon.description = payload.description;
  if (payload.price !== undefined) addon.price = payload.price;
  if (payload.priceUnit !== undefined) addon.priceUnit = payload.priceUnit;
  if (payload.isActive !== undefined) addon.isActive = payload.isActive;

  try {
    await addon.save();
  } catch (error) {
    return assertUniqueRow(error);
  }

  // The catalog is the source of truth for name and price, so providers that
  // already offer this add-on see the admin edit on their next agreement.
  const linked = {
    category: addon.category,
    name: addon.name,
    description: addon.description ?? '',
    price: addon.price,
    priceUnit: addon.priceUnit ?? 'one-time',
  };
  if (addon.isActive === false) {
    linked.isActive = false;
  }
  await ProviderAddon.updateMany({ catalogId: addon._id }, { $set: linked });

  return { addon: toSafeCatalogAddon(addon) };
};

/**
 * Retiring a catalog add-on hides it from every provider. Agreements that already
 * copied it keep their own name and price, so only new requests are affected.
 */
export const deleteCatalogAddon = async (addonId) => {
  const addon = await AddonCatalog.findById(addonId);
  if (!addon) {
    throw new AppError('Add-on not found', HTTP_STATUS.NOT_FOUND);
  }

  await ProviderAddon.updateMany({ catalogId: addon._id }, { $set: { isActive: false } });
  await addon.deleteOne();

  return { deleted: true, id: String(addonId) };
};
