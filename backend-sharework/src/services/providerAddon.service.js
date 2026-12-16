import AddonCatalog from '../models/AddonCatalog.js';
import ProviderAddon from '../models/ProviderAddon.js';
import ProviderProfile from '../models/ProviderProfile.js';
import User from '../models/User.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { toSafeProviderAddon } from '../utils/safeUser.js';
import { ensureDefaultAddonCatalog, toSafeCatalogAddon } from './addonCatalog.service.js';
import { assertActiveCategory } from './category.service.js';
import { assertLiveProviderWrite } from './providerProfileLock.js';

const assertProvider = (user) => {
  if (user?.role !== 'provider') {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
};

const loadStoredProvider = async (user) => {
  assertProvider(user);
  const stored = await User.findById(user.id).select('role providerApprovalStatus');
  if (!stored) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }
  return stored;
};

/** The category picked on the provider profile drives the recommended catalog. */
const loadProviderCategories = async (providerId) => {
  const profile = await ProviderProfile.findOne({ userId: providerId }).select('categories').lean();
  return (profile?.categories ?? []).map((name) => String(name ?? '').trim()).filter(Boolean);
};

/**
 * Every provider sees the fixed catalog rows for their own category plus the
 * custom add-ons they previously asked the admin to add. "isActive" here means
 * "this provider offers it to customers", not whether the admin catalog row exists.
 */
export const listProviderAddons = async (user, { category } = {}) => {
  assertProvider(user);
  const filter = { providerId: user.id };
  if (category) {
    filter.category = category;
  }

  const [addons, categories] = await Promise.all([
    ProviderAddon.find(filter).sort({ category: 1, name: 1, _id: 1 }).lean(),
    loadProviderCategories(user.id),
  ]);

  let catalog = [];
  if (categories.length > 0) {
    await ensureDefaultAddonCatalog();
    const [rows, linked] = await Promise.all([
      AddonCatalog.find({ category: { $in: categories }, isActive: true })
        .sort({ category: 1, sortOrder: 1, name: 1, _id: 1 })
        .lean(),
      ProviderAddon.find({ providerId: user.id, catalogId: { $exists: true, $ne: null } })
        .select('_id catalogId isActive')
        .lean(),
    ]);
    const byCatalogId = new Map(linked.map((row) => [String(row.catalogId), row]));
    catalog = rows.map((row) => {
      const mine = byCatalogId.get(String(row._id));
      return {
        ...toSafeCatalogAddon(row),
        providerAddonId: mine ? String(mine._id) : null,
        isActive: Boolean(mine && mine.isActive !== false),
      };
    });
  }

  return {
    addons: addons.map(toSafeProviderAddon),
    catalog,
    categories,
    category: categories[0] ?? null,
  };
};

/** Turn one admin catalog add-on on or off for this provider's profile. */
export const toggleProviderCatalogAddon = async (user, catalogId, { isActive }) => {
  assertProvider(user);

  const [categories, addon] = await Promise.all([
    loadProviderCategories(user.id),
    AddonCatalog.findById(catalogId),
  ]);

  if (!addon || addon.isActive === false) {
    throw new AppError('Add-on is not available', HTTP_STATUS.NOT_FOUND);
  }
  if (!categories.includes(addon.category)) {
    throw new AppError('This add-on is not available for your category', HTTP_STATUS.BAD_REQUEST);
  }

  let row = await ProviderAddon.findOne({ providerId: user.id, catalogId: addon._id });

  if (isActive) {
    const fields = {
      category: addon.category,
      name: addon.name,
      description: addon.description ?? '',
      price: addon.price,
      priceUnit: addon.priceUnit ?? 'one-time',
      isActive: true,
    };
    if (!row) {
      try {
        row = await ProviderAddon.create({ providerId: user.id, catalogId: addon._id, ...fields });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        row = await ProviderAddon.findOneAndUpdate(
          { providerId: user.id, catalogId: addon._id },
          { $set: fields },
          { new: true },
        );
      }
    } else {
      row.set(fields);
      await row.save();
    }
  } else if (row && row.isActive !== false) {
    row.isActive = false;
    await row.save();
  }

  return {
    addon: row ? toSafeProviderAddon(row) : null,
    catalog: {
      ...toSafeCatalogAddon(addon),
      providerAddonId: row ? String(row._id) : null,
      isActive: Boolean(row && row.isActive !== false),
    },
  };
};

export const createProviderAddon = async (user, payload) => {
  const stored = await loadStoredProvider(user);
  assertLiveProviderWrite(stored);
  await assertActiveCategory(payload.category);

  const addon = await ProviderAddon.create({
    providerId: user.id,
    category: payload.category,
    name: payload.name,
    description: payload.description ?? '',
    price: payload.price,
    priceUnit: payload.priceUnit ?? 'one-time',
    isActive: true,
  });

  return { addon: toSafeProviderAddon(addon) };
};

const loadOwnAddon = async (user, addonId) => {
  assertProvider(user);
  const addon = await ProviderAddon.findOne({ _id: addonId, providerId: user.id });

  if (!addon) {
    throw new AppError('Add-on not found', HTTP_STATUS.NOT_FOUND);
  }

  return addon;
};

export const updateProviderAddon = async (user, addonId, payload) => {
  const stored = await loadStoredProvider(user);
  const addon = await loadOwnAddon(user, addonId);
  const fields = Object.keys(payload);
  // Visibility is not profile content: an approved provider can always choose
  // which add-ons customers see without an admin change request.
  const onlyVisibility = fields.length > 0 && fields.every((field) => field === 'isActive');
  if (!onlyVisibility) {
    assertLiveProviderWrite(stored);
  }
  if (addon.catalogId && fields.some((field) => field !== 'isActive')) {
    throw new AppError(
      'Catalog add-ons are managed by ShareWork. You can only turn them on or off.',
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  if (payload.category !== undefined) {
    await assertActiveCategory(payload.category);
    addon.category = payload.category;
  }
  if (payload.name !== undefined) addon.name = payload.name;
  if (payload.description !== undefined) addon.description = payload.description;
  if (payload.price !== undefined) addon.price = payload.price;
  if (payload.priceUnit !== undefined) addon.priceUnit = payload.priceUnit;
  if (payload.isActive !== undefined) addon.isActive = payload.isActive;

  await addon.save();

  return { addon: toSafeProviderAddon(addon) };
};

/**
 * Add-ons already requested on an agreement keep their copied name/price, so deleting
 * only needs to hide the add-on from new requests. Historical rows stay readable.
 */
export const archiveProviderAddon = async (user, addonId) => {
  const stored = await loadStoredProvider(user);
  assertLiveProviderWrite(stored);
  const addon = await loadOwnAddon(user, addonId);
  addon.isActive = false;
  await addon.save();

  return { addon: toSafeProviderAddon(addon) };
};

/** Active catalog rows a customer can request on an agreement for this provider. */
export const listRequestableAddons = async (providerId, category) => {
  const filter = { providerId, isActive: true };
  if (category) {
    filter.category = category;
  }

  const addons = await ProviderAddon.find(filter).sort({ category: 1, name: 1, _id: 1 }).lean();
  return addons.map(toSafeProviderAddon);
};
