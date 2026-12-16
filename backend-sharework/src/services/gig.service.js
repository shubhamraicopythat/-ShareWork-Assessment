import Gig from '../models/Gig.js';
import Project from '../models/Project.js';
import User from '../models/User.js';
import { providerApprovalHidden } from '../constants/providerApproval.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { toSafeGig } from '../utils/safeUser.js';
import { persistUploads } from './file.service.js';
import { assertActiveCategory } from './category.service.js';
import { assertLiveProviderWrite } from './providerProfileLock.js';

const EDITABLE_FIELDS = [
  'title',
  'category',
  'description',
  'packages',
  'faqs',
  'requirements',
  'isActive',
];

export const createGig = async (providerId, payload, files = []) => {
  const provider = await User.findById(providerId).select('role providerApprovalStatus');
  assertLiveProviderWrite(provider);
  await assertActiveCategory(payload.category);
  const gig = await Gig.create({
    providerId,
    title: payload.title,
    category: payload.category,
    description: payload.description,
    packages: payload.packages,
    faqs: payload.faqs ?? [],
    requirements: payload.requirements,
    portfolioImages: [],
  });

  const uploadList = Array.isArray(files) ? files : [];
  if (uploadList.length) {
    gig.portfolioImages = await persistUploads({
      files: uploadList,
      ownerId: providerId,
      kind: 'portfolio',
      gigId: gig._id,
    });
    await gig.save();
  }

  return { gig: toSafeGig(gig) };
};

export const updateGig = async (providerId, gigId, payload, files = []) => {
  const provider = await User.findById(providerId).select('role providerApprovalStatus');
  assertLiveProviderWrite(provider);
  const gig = await Gig.findById(gigId);

  if (!gig) {
    throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
  }

  if (String(gig.providerId) !== String(providerId)) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  for (const field of EDITABLE_FIELDS) {
    if (payload[field] !== undefined) {
      if (field === 'category') {
        await assertActiveCategory(payload.category);
      }
      gig[field] = payload[field];
    }
  }

  const uploadList = Array.isArray(files) ? files : [];
  if (uploadList.length) {
    const uploaded = await persistUploads({
      files: uploadList,
      ownerId: providerId,
      kind: 'portfolio',
      gigId: gig._id,
    });
    gig.portfolioImages = [...(gig.portfolioImages ?? []), ...uploaded];
  }

  await gig.save();

  return { gig: toSafeGig(gig) };
};

export const deleteGig = async (providerId, gigId) => {
  const provider = await User.findById(providerId).select('role providerApprovalStatus');
  assertLiveProviderWrite(provider);
  const gig = await Gig.findById(gigId);
  if (!gig) {
    throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
  }
  if (String(gig.providerId) !== String(providerId)) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }
  const used = await Project.countDocuments({ gigId: gig._id });
  if (used > 0) {
    throw new AppError('This gig is used by a project and cannot be deleted', HTTP_STATUS.CONFLICT);
  }
  await gig.deleteOne();
  return { deleted: true };
};

export const getGig = async (gigId) => {
  const gig = await Gig.findById(gigId);

  if (!gig) {
    throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
  }

  const provider = await User.findById(gig.providerId).select('role providerApprovalStatus');
  if (!provider || provider.role !== 'provider' || providerApprovalHidden(provider)) {
    throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
  }

  return { gig: toSafeGig(gig) };
};
