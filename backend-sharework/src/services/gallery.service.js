import mongoose from 'mongoose';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Category from '../models/Category.js';
import GalleryLike from '../models/GalleryLike.js';
import GalleryProject from '../models/GalleryProject.js';
import StoredFile from '../models/StoredFile.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { writeAudit } from './audit.service.js';
import { ensureDefaultCategories } from './category.service.js';
import { deleteStoredFile, persistUploads, toPublicFileRef } from './file.service.js';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PROVIDER_FIELDS = 'name avatar role isBanned providerApprovalStatus';

const providerIsAvailable = (provider) =>
  Boolean(
    provider &&
      provider.role === 'provider' &&
      !provider.isBanned &&
      provider.providerApprovalStatus !== 'pending' &&
      provider.providerApprovalStatus !== 'rejected',
  );

const providerProjection = {
  _id: 1,
  name: 1,
  avatar: 1,
  role: 1,
  isBanned: 1,
  providerApprovalStatus: 1,
};

const providerLookupStage = {
  $lookup: {
    from: 'users',
    let: { galleryProviderId: '$providerId' },
    pipeline: [
      { $match: { $expr: { $eq: ['$_id', '$$galleryProviderId'] } } },
      { $project: providerProjection },
    ],
    as: 'providerDoc',
  },
};

const providerUnwindStage = {
  $unwind: { path: '$providerDoc', preserveNullAndEmptyArrays: true },
};

const likesCountStage = {
  $lookup: {
    from: 'gallerylikes',
    let: { galleryProjectId: '$_id' },
    pipeline: [
      { $match: { $expr: { $eq: ['$projectId', '$$galleryProjectId'] } } },
      { $count: 'count' },
    ],
    as: 'likeCountRows',
  },
};

const customerLikeLookup = (customerId) => ({
  $lookup: {
    from: 'gallerylikes',
    let: { galleryProjectId: '$_id' },
    pipeline: [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ['$projectId', '$$galleryProjectId'] },
              { $eq: ['$customerId', new mongoose.Types.ObjectId(customerId)] },
            ],
          },
        },
      },
      { $limit: 1 },
      { $project: { _id: 1 } },
    ],
    as: 'myLikeRows',
  },
});

/**
 * Converts a gallery project document (plain, populated, or aggregation row)
 * into the public or admin response shape. Provider names and avatars always
 * come from the joined user document, never from stored gallery input.
 */
export const toGalleryProject = (doc, { forAdmin = false } = {}) => {
  const providerDoc =
    doc.providerDoc ??
    doc.provider ??
    (doc.providerId && typeof doc.providerId === 'object' ? doc.providerId : null);
  const providerIdValue =
    doc.providerId && typeof doc.providerId === 'object' ? doc.providerId._id : doc.providerId;
  const available = providerIsAvailable(providerDoc);
  const thumbnailFileId = doc.thumbnailFileId ? String(doc.thumbnailFileId) : null;

  const project = {
    id: String(doc._id),
    title: doc.title,
    description: doc.description ?? '',
    liveUrl: doc.liveUrl,
    categories: doc.categories ?? [],
    thumbnail: thumbnailFileId ? { id: thumbnailFileId, url: `/api/files/${thumbnailFileId}` } : null,
    status: doc.status,
    featured: Boolean(doc.featured),
    displayOrder: Number(doc.displayOrder) || 0,
    likesCount: Number(doc.likesCount) || 0,
    likedByMe: Boolean(doc.likedByMe),
    providerUnavailable: !available,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };

  if (forAdmin) {
    project.providerId = providerIdValue ? String(providerIdValue) : '';
    project.thumbnailFileId = thumbnailFileId;
    project.provider = providerDoc
      ? {
          id: String(providerDoc._id),
          name: providerDoc.name,
          avatar: providerDoc.avatar || '',
          available,
        }
      : null;
    return project;
  }

  // A deleted, banned, pending, or rejected provider must not leak into the
  // public payload. The project itself stays visible with a graceful fallback.
  project.provider = available
    ? {
        id: String(providerDoc._id),
        name: providerDoc.name,
        avatar: providerDoc.avatar || '',
      }
    : null;
  return project;
};

const buildListPipeline = ({ filter, customerId, likedOnly, page, limit }) => {
  const pipeline = [{ $match: filter }];

  if (customerId) {
    pipeline.push(customerLikeLookup(customerId));
  }
  if (likedOnly) {
    pipeline.push({ $match: { 'myLikeRows.0': { $exists: true } } });
  }

  const skip = (page - 1) * limit;

  pipeline.push({
    $facet: {
      items: [
        { $sort: { featured: -1, displayOrder: 1, createdAt: -1, _id: -1 } },
        { $skip: skip },
        { $limit: limit },
        providerLookupStage,
        providerUnwindStage,
        likesCountStage,
        {
          $addFields: {
            likedByMe: customerId ? { $gt: [{ $size: '$myLikeRows' }, 0] } : false,
            likesCount: { $ifNull: [{ $arrayElemAt: ['$likeCountRows.count', 0] }, 0] },
          },
        },
        { $project: { likeCountRows: 0, myLikeRows: 0 } },
      ],
      total: [{ $count: 'count' }],
    },
  });

  return pipeline;
};

export const listGalleryProjects = async ({
  query,
  viewer,
  likedOnly = false,
  forAdmin = false,
} = {}) => {
  const {
    category,
    q,
    provider,
    liked,
    status,
    page = 1,
    limit = forAdmin ? 10 : 12,
  } = query ?? {};

  const filter = {};
  if (forAdmin) {
    if (status) filter.status = status;
  } else {
    filter.status = 'published';
  }
  if (category) filter.categories = category;
  if (provider) filter.providerId = new mongoose.Types.ObjectId(provider);
  if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' };

  const customerId = viewer?.role === 'customer' ? viewer.id : null;
  const wantsLiked = likedOnly || liked === true;

  if (wantsLiked && !customerId) {
    throw new AppError(
      viewer ? 'Only customers can view liked projects' : 'Authentication required',
      viewer ? HTTP_STATUS.FORBIDDEN : HTTP_STATUS.UNAUTHORIZED,
    );
  }

  const [result] = await GalleryProject.aggregate(
    buildListPipeline({
      filter,
      customerId,
      likedOnly: wantsLiked,
      page,
      limit,
    }),
  );

  const rows = result?.items ?? [];
  const total = result?.total?.[0]?.count ?? 0;

  return {
    projects: rows.map((row) => toGalleryProject(row, { forAdmin })),
    total,
    page,
    pageSize: limit,
    hasMore: page * limit < total,
  };
};

const loadGalleryProject = async (projectId, { forAdmin = false, viewer } = {}) => {
  const project = await GalleryProject.findById(projectId)
    .populate('providerId', PROVIDER_FIELDS)
    .lean();

  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  if (!forAdmin && project.status !== 'published' && viewer?.role !== 'admin') {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  const [likesCount, liked] = await Promise.all([
    GalleryLike.countDocuments({ projectId: project._id }),
    viewer?.role === 'customer'
      ? GalleryLike.exists({ customerId: viewer.id, projectId: project._id })
      : null,
  ]);

  return toGalleryProject(
    { ...project, likesCount, likedByMe: Boolean(liked) },
    { forAdmin },
  );
};

export const getGalleryProject = async (projectId, viewer) =>
  loadGalleryProject(projectId, { viewer });

export const getAdminGalleryProject = async (projectId) =>
  loadGalleryProject(projectId, { forAdmin: true });

const assertGalleryProvider = async (providerId) => {
  const provider = await User.findOne({ _id: providerId, role: 'provider' })
    .select(PROVIDER_FIELDS)
    .lean();

  if (!provider) {
    throw new AppError(
      'Provider ID does not match an existing provider',
      HTTP_STATUS.BAD_REQUEST,
      { code: 'invalid_provider' },
    );
  }

  if (!providerIsAvailable(provider)) {
    throw new AppError(
      'This provider is not available in the public gallery',
      HTTP_STATUS.BAD_REQUEST,
      { code: 'provider_unavailable' },
    );
  }

  return provider;
};

const assertGalleryCategories = async (categories) => {
  await ensureDefaultCategories();
  const found = await Category.find({ name: { $in: categories } })
    .select('name')
    .lean();
  const known = new Set(found.map((item) => item.name));
  const missing = categories.filter((name) => !known.has(name));

  if (missing.length > 0) {
    throw new AppError(
      `Unknown categories: ${missing.join(', ')}`,
      HTTP_STATUS.BAD_REQUEST,
      { code: 'invalid_categories' },
    );
  }

  return categories;
};

const assertGalleryThumbnail = async (thumbnailFileId) => {
  if (!thumbnailFileId) return null;

  const file = await StoredFile.findOne({ _id: thumbnailFileId, kind: 'gallery_thumbnail' })
    .select('ownerId originalName mimeType size')
    .lean();

  if (!file) {
    throw new AppError(
      'Thumbnail file not found. Upload the image again.',
      HTTP_STATUS.BAD_REQUEST,
      { code: 'invalid_thumbnail' },
    );
  }

  return file;
};

const removeStoredFileQuietly = async (fileId) => {
  if (!fileId) return;

  try {
    const file = await StoredFile.findById(fileId).select('ownerId').lean();
    if (!file) return;
    await deleteStoredFile(fileId, { id: String(file.ownerId) });
  } catch {
    // A leftover thumbnail must never fail the project write or delete.
    console.error('gallery_thumbnail_cleanup_failed');
  }
};

export const uploadGalleryThumbnail = async (adminId, file) => {
  if (!file) {
    throw new AppError('Thumbnail image is required', HTTP_STATUS.BAD_REQUEST);
  }

  const [stored] = await persistUploads({
    files: [file],
    ownerId: adminId,
    kind: 'gallery_thumbnail',
  });

  return { file: toPublicFileRef(stored) };
};

export const createGalleryProject = async (payload, actor) => {
  const [provider] = await Promise.all([
    assertGalleryProvider(payload.providerId),
    assertGalleryCategories(payload.categories),
    assertGalleryThumbnail(payload.thumbnailFileId),
  ]);

  const project = await GalleryProject.create({
    title: payload.title,
    description: payload.description ?? '',
    liveUrl: payload.liveUrl,
    categories: payload.categories,
    providerId: provider._id,
    thumbnailFileId: payload.thumbnailFileId ?? undefined,
    status: payload.status ?? 'unpublished',
    featured: payload.featured ?? false,
    displayOrder: payload.displayOrder ?? 0,
    createdBy: actor?.id,
  });

  await writeAudit({
    adminId: actor?.id,
    action: 'gallery_project.create',
    targetType: 'gallery_project',
    targetId: project._id,
    currentState: {
      title: project.title,
      status: project.status,
      categories: project.categories,
      providerId: String(project.providerId),
      liveUrl: project.liveUrl,
    },
  });

  return { project: await getAdminGalleryProject(project._id) };
};

export const updateGalleryProject = async (projectId, payload, actor) => {
  const project = await GalleryProject.findById(projectId);
  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  const previousThumbnail = project.thumbnailFileId;
  const previousState = {
    title: project.title,
    liveUrl: project.liveUrl,
    categories: project.categories,
    providerId: String(project.providerId),
    status: project.status,
    featured: project.featured,
    displayOrder: project.displayOrder,
    thumbnailFileId: project.thumbnailFileId ? String(project.thumbnailFileId) : null,
  };

  if (payload.providerId !== undefined) {
    const provider = await assertGalleryProvider(payload.providerId);
    project.providerId = provider._id;
  }
  if (payload.categories !== undefined) {
    project.categories = await assertGalleryCategories(payload.categories);
  }
  if (payload.thumbnailFileId !== undefined && payload.thumbnailFileId !== null) {
    await assertGalleryThumbnail(payload.thumbnailFileId);
  }

  if (payload.title !== undefined) project.title = payload.title;
  if (payload.description !== undefined) project.description = payload.description ?? '';
  if (payload.liveUrl !== undefined) project.liveUrl = payload.liveUrl;
  if (payload.thumbnailFileId !== undefined) {
    project.thumbnailFileId = payload.thumbnailFileId ?? undefined;
  }
  if (payload.status !== undefined) project.status = payload.status;
  if (payload.featured !== undefined) project.featured = payload.featured;
  if (payload.displayOrder !== undefined) project.displayOrder = payload.displayOrder;

  await project.save();

  if (
    previousThumbnail &&
    String(previousThumbnail) !== String(project.thumbnailFileId ?? '')
  ) {
    await removeStoredFileQuietly(previousThumbnail);
  }

  await writeAudit({
    adminId: actor?.id,
    action: 'gallery_project.update',
    targetType: 'gallery_project',
    targetId: project._id,
    previousState,
    currentState: {
      title: project.title,
      liveUrl: project.liveUrl,
      categories: project.categories,
      providerId: String(project.providerId),
      status: project.status,
      featured: project.featured,
      displayOrder: project.displayOrder,
      thumbnailFileId: project.thumbnailFileId ? String(project.thumbnailFileId) : null,
    },
  });

  return { project: await getAdminGalleryProject(project._id) };
};

export const setGalleryProjectStatus = async (projectId, status, actor) => {
  const project = await GalleryProject.findById(projectId);
  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  const previousStatus = project.status;
  project.status = status;
  await project.save();

  await writeAudit({
    adminId: actor?.id,
    action: status === 'published' ? 'gallery_project.publish' : 'gallery_project.unpublish',
    targetType: 'gallery_project',
    targetId: project._id,
    previousState: { status: previousStatus },
    currentState: { status },
  });

  return {
    changed: previousStatus !== status,
    project: await getAdminGalleryProject(project._id),
  };
};

export const deleteGalleryProject = async (projectId, actor) => {
  const project = await GalleryProject.findById(projectId);
  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  const thumbnailFileId = project.thumbnailFileId;
  const previousState = {
    title: project.title,
    status: project.status,
    categories: project.categories,
    providerId: String(project.providerId),
    liveUrl: project.liveUrl,
  };

  await Promise.all([
    GalleryLike.deleteMany({ projectId: project._id }),
    project.deleteOne(),
  ]);

  await removeStoredFileQuietly(thumbnailFileId);

  await writeAudit({
    adminId: actor?.id,
    action: 'gallery_project.delete',
    targetType: 'gallery_project',
    targetId: projectId,
    previousState,
  });

  return { deleted: true, id: String(projectId) };
};

export const likeGalleryProject = async (customerId, projectId) => {
  const project = await GalleryProject.findOne({ _id: projectId, status: 'published' })
    .select('_id')
    .lean();

  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  try {
    // The unique (customerId, projectId) index makes this idempotent even when
    // two requests race each other.
    await GalleryLike.updateOne(
      { customerId, projectId },
      { $setOnInsert: { customerId, projectId } },
      { upsert: true },
    );
  } catch (error) {
    if (error?.code !== 11000) throw error;
  }

  const likesCount = await GalleryLike.countDocuments({ projectId });

  return { projectId: String(projectId), liked: true, likesCount };
};

export const unlikeGalleryProject = async (customerId, projectId) => {
  const project = await GalleryProject.findById(projectId).select('_id').lean();
  if (!project) {
    throw new AppError('Gallery project not found', HTTP_STATUS.NOT_FOUND);
  }

  await GalleryLike.deleteOne({ customerId, projectId });
  const likesCount = await GalleryLike.countDocuments({ projectId });

  return { projectId: String(projectId), liked: false, likesCount };
};

/**
 * Published live projects per provider. Provider cards and profiles show this
 * number so their project count matches the Live Projects gallery.
 */
export const countPublishedProjectsByProvider = async (providerIds = []) => {
  const ids = [...new Set(providerIds.map((id) => String(id ?? '')))]
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (ids.length === 0) {
    return new Map();
  }

  const rows = await GalleryProject.aggregate([
    { $match: { status: 'published', providerId: { $in: ids } } },
    { $group: { _id: '$providerId', count: { $sum: 1 } } },
  ]);

  return new Map(rows.map((row) => [String(row._id), row.count]));
};

export const listGalleryProvidersForAdmin = async ({ q, limit = 50 } = {}) => {
  const filter = { role: 'provider' };

  if (q) {
    const pattern = escapeRegex(q);
    const or = [
      { name: { $regex: pattern, $options: 'i' } },
      { email: { $regex: pattern, $options: 'i' } },
    ];
    if (/^[a-fA-F0-9]{24}$/.test(q)) {
      or.push({ _id: q });
    }
    filter.$or = or;
  }

  const providers = await User.find(filter)
    .select(`${PROVIDER_FIELDS} email`)
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();

  return {
    providers: providers.map((provider) => ({
      id: String(provider._id),
      name: provider.name,
      email: provider.email,
      avatar: provider.avatar || '',
      providerApprovalStatus: provider.providerApprovalStatus ?? null,
      isBanned: Boolean(provider.isBanned),
      available: providerIsAvailable(provider),
    })),
  };
};

export const getGalleryStats = async () => {
  const [total, published, likes, featured] = await Promise.all([
    GalleryProject.countDocuments(),
    GalleryProject.countDocuments({ status: 'published' }),
    GalleryLike.countDocuments(),
    GalleryProject.countDocuments({ featured: true }),
  ]);

  return {
    stats: {
      total,
      published,
      unpublished: total - published,
      likes,
      featured,
    },
  };
};
