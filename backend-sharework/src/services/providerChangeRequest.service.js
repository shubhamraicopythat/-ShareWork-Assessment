import mongoose from 'mongoose';
import { startingPriceForCategory } from '../constants/gigPackages.js';
import { DISCOVERY_PAGE_SIZE } from '../constants/pagination.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import Gig from '../models/Gig.js';
import Project from '../models/Project.js';
import ProviderAddon from '../models/ProviderAddon.js';
import ProviderProfile from '../models/ProviderProfile.js';
import ProviderProfileChangeRequest from '../models/ProviderProfileChangeRequest.js';
import StoredFile from '../models/StoredFile.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import {
  toSafeGig,
  toSafeProviderAddon,
  toSafeProviderProfile,
} from '../utils/safeUser.js';
import { writeAudit, writeSystemAudit } from './audit.service.js';
import { assertActiveCategory } from './category.service.js';
import { clearLandingCache } from './landing.service.js';
import { persistUploads } from './file.service.js';
import { normalizeSubCategories } from '../constants/subCategories.js';
import { TALENT_CATEGORY } from '../constants/talent.js';
import { queueProviderChangeNotices } from './providerApprovalNotice.service.js';
import { isApprovedProvider } from './providerProfileLock.js';
import { getIoOrNull } from '../config/socketRegistry.js';
import { scheduleProviderOnlineEmails } from './providerOnlineEmail.service.js';

const OPEN_MESSAGE =
  'A change request is already pending review. Wait for the admin decision before submitting more changes.';

const summarize = (payload) => ({
  profileFields: Object.keys(payload.profile || {}),
  availabilityFields: Object.keys(payload.availability || {}),
  gigs: (payload.gigs || []).map((op) => ({
    op: op.op,
    gigId: op.gigId || null,
    title: op.gig?.title || '',
  })),
  addons: (payload.addons || []).map((op) => ({
    op: op.op,
    addonId: op.addonId || null,
    name: op.addon?.name || '',
  })),
});

const bind = (query, session) => (session ? query.session(session) : query);
const writeOptions = (session) => (session ? { session } : {});
const SYSTEM_PROFILE_FIELDS = ['rating', 'reviewsCount', 'totalEarnings', 'completedProjects', 'responseTime'];

let interruptPhase = null;
let persistHook = null;

export const setProviderChangeInterruptForTests = (phase) => {
  interruptPhase = phase || null;
};

export const setProviderChangePersistHookForTests = (hook) => {
  persistHook = hook || null;
};

const interruptAt = (phase) => {
  if (interruptPhase !== phase) return;
  interruptPhase = null;
  const error = new Error(`apply interrupted at ${phase}`);
  error.changeInterrupt = true;
  throw error;
};
const revisionValue = (user) => Number(user?.providerProfileRevision || 0);

const transactionsUnsupported = (error) => {
  const message = String(error?.message || '');
  return (
    message.includes('Transaction numbers are only allowed') ||
    message.includes('replica set member') ||
    error?.codeName === 'IllegalOperation'
  );
};

export const toChangeRequest = (request, audience = 'provider') => {
  const status = audience === 'provider' && request.status === 'applying' ? 'pending' : request.status;
  const section = (value) => (value == null ? undefined : value);
  return {
    id: String(request._id),
    providerId: String(request.providerId),
    generation: request.generation,
    baseRevision: request.baseRevision ?? 0,
    status,
    proposed: {
      profile: section(request.profile),
      availability: section(request.availability),
      gigs: section(request.gigs),
      addons: section(request.addons),
    },
    reviewReason: request.reviewReason || '',
    reviewedBy: request.reviewedBy ? String(request.reviewedBy) : null,
    reviewedAt: request.reviewedAt || null,
    submittedAt: request.submittedAt || request.createdAt,
    appliedAt: request.appliedAt || null,
    history: (request.history || []).map((item) => ({
      generation: item.generation,
      action: item.action,
      actorId: item.actorId ? String(item.actorId) : null,
      reason: item.reason || '',
      summary: item.summary || null,
      at: item.at,
    })),
  };
};

const requireApprovedProvider = async (providerId) => {
  const provider = await User.findById(providerId);
  if (!provider || provider.role !== 'provider') {
    throw new AppError('Provider not found', HTTP_STATUS.NOT_FOUND);
  }
  if (!isApprovedProvider(provider)) {
    throw new AppError(
      'Change requests are for approved providers. Finish the initial review before requesting a profile change.',
      HTTP_STATUS.FORBIDDEN,
    );
  }
  return provider;
};

const assertOwnedGig = async (providerId, gigId) => {
  const gig = await Gig.findOne({ _id: gigId, providerId });
  if (!gig) throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
  return gig;
};

const assertOwnedAddon = async (providerId, addonId) => {
  const addon = await ProviderAddon.findOne({ _id: addonId, providerId });
  if (!addon) throw new AppError('Add-on not found', HTTP_STATUS.NOT_FOUND);
  return addon;
};

const assertProposalFiles = async (providerId, fileIds = []) => {
  if (!fileIds.length) return;
  const unique = [...new Set(fileIds.map(String))];
  const files = await StoredFile.find({
    _id: { $in: unique },
    ownerId: providerId,
    kind: 'change_proposal',
  }).select('_id');
  if (files.length !== unique.length) {
    throw new AppError('One or more proposal files are missing or already published.', HTTP_STATUS.BAD_REQUEST);
  }
};

const validatePayloadOwnership = async (providerId, payload) => {
  for (const op of payload.gigs || []) {
    if (op.op === 'create') {
      await assertActiveCategory(op.gig.category);
      await assertProposalFiles(providerId, op.addPortfolioFileIds);
      continue;
    }
    const gig = await assertOwnedGig(providerId, op.gigId);
    if (op.op === 'delete') {
      const used = await Project.countDocuments({ gigId: gig._id });
      if (used > 0) {
        throw new AppError('This gig is used by a project and cannot be deleted', HTTP_STATUS.CONFLICT);
      }
    }
    if (op.op === 'update') {
      if (op.gig?.category) await assertActiveCategory(op.gig.category);
      await assertProposalFiles(providerId, op.addPortfolioFileIds);
      const currentIds = new Set((gig.portfolioImages || []).map((item) => String(item.fileId)));
      for (const fileId of op.removePortfolioFileIds || []) {
        if (!currentIds.has(String(fileId))) {
          throw new AppError('A portfolio file on this gig was not found.', HTTP_STATUS.BAD_REQUEST);
        }
      }
    }
  }

  for (const op of payload.addons || []) {
    if (op.op === 'create') {
      await assertActiveCategory(op.addon.category);
      continue;
    }
    await assertOwnedAddon(providerId, op.addonId);
    if (op.addon?.category) await assertActiveCategory(op.addon.category);
  }

  for (const name of payload.profile?.categories || []) {
    await assertActiveCategory(name);
  }
};

const sectionFields = (payload) => ({
  profile: payload.profile ?? null,
  availability: payload.availability ?? null,
  gigs: payload.gigs ?? null,
  addons: payload.addons ?? null,
});

const releaseDraft = async (draft) => {
  if (!draft?._id) return;
  await ProviderProfileChangeRequest.deleteOne({
    _id: draft._id,
    providerId: draft.providerId,
    status: 'draft',
  });
};

const insertPendingRequest = async (doc) => {
  const draft = await ProviderProfileChangeRequest.create({ ...doc, status: 'draft' });
  try {
    if (persistHook) await persistHook(draft);
    const promoted = await ProviderProfileChangeRequest.findOneAndUpdate(
      { _id: draft._id, providerId: draft.providerId, status: 'draft' },
      { $set: { status: 'pending' } },
      { new: true },
    );
    if (!promoted) {
      throw new AppError(OPEN_MESSAGE, HTTP_STATUS.CONFLICT);
    }
    return promoted;
  } catch (error) {
    await releaseDraft(draft);
    if (error?.code === 11000) {
      throw new AppError(OPEN_MESSAGE, HTTP_STATUS.CONFLICT);
    }
    throw error;
  }
};

const notifySafely = async (provider, request, event) => {
  try {
    await queueProviderChangeNotices(provider, request, event);
  } catch {
    console.error('Provider change notice failed');
  }
};

const auditSafely = async (fn) => {
  try {
    await fn();
  } catch {
    console.error('Provider change audit failed');
  }
};

export const uploadChangeFiles = async (providerId, files = []) => {
  await requireApprovedProvider(providerId);
  const uploadList = Array.isArray(files) ? files : [];
  if (!uploadList.length) {
    throw new AppError('Choose a file to upload', HTTP_STATUS.BAD_REQUEST);
  }
  const stored = await persistUploads({
    files: uploadList,
    ownerId: providerId,
    kind: 'change_proposal',
  });
  return {
    files: stored.map((file) => ({
      id: String(file.fileId),
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
    })),
  };
};

export const getCurrentChangeRequest = async (providerId) => {
  const open = await ProviderProfileChangeRequest.findOne({
    providerId,
    status: { $in: ['pending', 'changes_requested', 'applying'] },
  });
  const request =
    open ||
    (await ProviderProfileChangeRequest.findOne({ providerId }).sort({ submittedAt: -1, _id: -1 }));
  return { request: request ? toChangeRequest(request, 'provider') : null };
};

export const listOwnChangeRequests = async (providerId, page = 1) => {
  const skip = (page - 1) * DISCOVERY_PAGE_SIZE;
  const [requests, total] = await Promise.all([
    ProviderProfileChangeRequest.find({ providerId, status: { $ne: 'draft' } })
      .sort({ submittedAt: -1, _id: -1 })
      .skip(skip)
      .limit(DISCOVERY_PAGE_SIZE),
    ProviderProfileChangeRequest.countDocuments({ providerId, status: { $ne: 'draft' } }),
  ]);
  return {
    requests: requests.map((request) => toChangeRequest(request, 'provider')),
    total,
    page,
  };
};

const preparePayload = async (providerId, payload) => {
  await validatePayloadOwnership(providerId, payload);
  // A pending proposal must still leave one engagement model on for customers.
  if (
    payload.profile &&
    (payload.profile.hourlyPricing !== undefined ||
      payload.profile.projectPricingEnabled !== undefined)
  ) {
    const current = await ProviderProfile.findOne({ userId: providerId })
      .select('hourlyPricing projectPricingEnabled')
      .lean();
    const hourly =
      payload.profile.hourlyPricing !== undefined
        ? Boolean(payload.profile.hourlyPricing.enabled)
        : Boolean(current?.hourlyPricing?.enabled);
    const project =
      payload.profile.projectPricingEnabled !== undefined
        ? payload.profile.projectPricingEnabled
        : current?.projectPricingEnabled !== false;
    const rate = Number(
      payload.profile.hourlyPricing?.rate ?? current?.hourlyPricing?.rate ?? 0,
    );

    if (!hourly && !project) {
      throw new AppError('Enable at least one engagement model', HTTP_STATUS.BAD_REQUEST);
    }
    if (hourly && !(rate >= 99)) {
      throw new AppError('Hourly rate must be at least 99', HTTP_STATUS.BAD_REQUEST);
    }
  }
  // Mandatory provider fields cannot be cleared by an edit request either.
  if (payload.profile) {
    const current = await ProviderProfile.findOne({ userId: providerId })
      .select('title location bio subCategories')
      .lean();
    const next = {
      title: payload.profile.title ?? current?.title,
      location: payload.profile.location ?? current?.location,
      bio: payload.profile.bio ?? current?.bio,
      subCategories: payload.profile.subCategories ?? current?.subCategories,
    };

    for (const [label, value] of [
      ['Professional title', next.title],
      ['Location', next.location],
      ['Bio', next.bio],
    ]) {
      if (!String(value ?? '').trim()) {
        throw new AppError(`${label} is required on your provider profile`, HTTP_STATUS.BAD_REQUEST);
      }
    }
    if (!Array.isArray(next.subCategories) || next.subCategories.length === 0) {
      throw new AppError(
        'Select at least one sub-category on your provider profile',
        HTTP_STATUS.BAD_REQUEST,
      );
    }
    if (payload.profile.avatar !== undefined && !String(payload.profile.avatar).trim()) {
      throw new AppError(
        'Upload a profile picture to publish your provider profile',
        HTTP_STATUS.BAD_REQUEST,
      );
    }
  }
  // A talent profile cannot go live without its resume and hiring details.
  if (payload.profile) {
    const current = await ProviderProfile.findOne({ userId: providerId })
      .select('categories resume yearsOfExperience employmentPreference availabilityStatus')
      .lean();
    const nextCategories = payload.profile.categories ?? current?.categories ?? [];
    if (nextCategories.includes(TALENT_CATEGORY)) {
      if (!current?.resume?.fileId) {
        throw new AppError(
          'Upload a PDF resume before publishing your talent profile',
          HTTP_STATUS.BAD_REQUEST,
        );
      }
      const years =
        payload.profile.yearsOfExperience !== undefined
          ? payload.profile.yearsOfExperience
          : current?.yearsOfExperience;
      const employment = payload.profile.employmentPreference ?? current?.employmentPreference;
      const availability = payload.profile.availabilityStatus ?? current?.availabilityStatus;

      if (years === undefined || years === null) {
        throw new AppError('Add your years of experience to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }
      if (!employment) {
        throw new AppError('Choose an employment preference to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }
      if (!availability) {
        throw new AppError('Choose an availability status to publish your talent profile', HTTP_STATUS.BAD_REQUEST);
      }
    }
  }

  return { payload };
};

export const submitChangeRequest = async (providerId, payload) => {
  const provider = await requireApprovedProvider(providerId);
  const open = await ProviderProfileChangeRequest.findOne({
    providerId,
    status: { $in: ['pending', 'changes_requested', 'applying'] },
  }).select('_id status');
  if (open) {
    throw new AppError(
      open.status === 'changes_requested'
        ? 'Correct the open request instead of creating another one.'
        : OPEN_MESSAGE,
      HTTP_STATUS.CONFLICT,
    );
  }

  const prepared = await preparePayload(providerId, payload);
  if (prepared.blocked) return prepared.blocked;

  const summary = summarize(payload);
  try {
    const request = await insertPendingRequest({
      providerId,
      generation: 1,
      baseRevision: revisionValue(provider),
      submittedAt: new Date(),
      ...sectionFields(payload),
      history: [
        {
          generation: 1,
          action: 'submitted',
          actorId: provider._id,
          summary,
          at: new Date(),
        },
      ],
    });
    await notifySafely(provider, request, 'change_submitted');
    await auditSafely(() =>
      writeSystemAudit({
        action: 'provider_change.submit',
        targetType: 'provider_change_request',
        targetId: request._id,
        currentState: { status: 'pending', generation: 1 },
        metadata: { providerId: String(provider._id), summary },
      }),
    );
    return { request: toChangeRequest(request, 'provider') };
  } catch (error) {
    if (error?.code === 11000) {
      throw new AppError(OPEN_MESSAGE, HTTP_STATUS.CONFLICT);
    }
    throw error;
  }
};

export const resubmitChangeRequest = async (providerId, payload) => {
  const provider = await requireApprovedProvider(providerId);
  const prepared = await preparePayload(providerId, payload);
  if (prepared.blocked) return prepared.blocked;

  const generation = payload.generation;
  const summary = summarize(payload);
  const updated = await ProviderProfileChangeRequest.findOneAndUpdate(
    { providerId, status: 'changes_requested', generation },
    {
      $set: {
        generation: generation + 1,
        baseRevision: revisionValue(provider),
        status: 'pending',
        reviewReason: '',
        submittedAt: new Date(),
        ...sectionFields(payload),
      },
      $push: {
        history: {
          generation: generation + 1,
          action: 'submitted',
          actorId: provider._id,
          summary,
          at: new Date(),
        },
      },
    },
    { new: true },
  );
  if (!updated) {
    const pending = await ProviderProfileChangeRequest.findOne({
      providerId,
      status: { $in: ['pending', 'applying'] },
    }).select('_id');
    throw new AppError(
      pending ? OPEN_MESSAGE : 'This correction was already resubmitted or is no longer waiting for corrections.',
      HTTP_STATUS.CONFLICT,
    );
  }
  await notifySafely(provider, updated, 'change_submitted');
  await auditSafely(() =>
    writeSystemAudit({
      action: 'provider_change.resubmit',
      targetType: 'provider_change_request',
      targetId: updated._id,
      currentState: { status: 'pending', generation: generation + 1 },
      metadata: { providerId: String(provider._id), summary },
    }),
  );
  return { request: toChangeRequest(updated, 'provider') };
};

const revisionFilter = (providerId, baseRevision) => {
  if (baseRevision === 0) {
    return {
      _id: providerId,
      $or: [
        { providerProfileRevision: 0 },
        { providerProfileRevision: null },
        { providerProfileRevision: { $exists: false } },
      ],
    };
  }
  return { _id: providerId, providerProfileRevision: baseRevision };
};

const applyPayload = async (providerId, request, session) => {
  const profile = await bind(ProviderProfile.findOne({ userId: providerId }), session);
  if (!profile) throw new AppError('Provider profile not found', HTTP_STATUS.NOT_FOUND);

  const userSet = {};
  const profileChange = request.profile;
  if (profileChange?.name !== undefined) userSet.name = profileChange.name;
  if (profileChange?.avatar !== undefined) {
    userSet.avatar = profileChange.avatar;
  }
  if (profileChange?.title !== undefined) profile.title = profileChange.title;
  if (profileChange?.location !== undefined) profile.location = profileChange.location;
  if (profileChange?.bio !== undefined) profile.bio = profileChange.bio;
  if (profileChange?.skills !== undefined) profile.skills = profileChange.skills;
  if (profileChange?.categories !== undefined) {
    profile.categories = profileChange.categories;
    profile.startingPrice = startingPriceForCategory(profileChange.categories[0]);
  }
  if (profileChange?.subCategories !== undefined) profile.subCategories = normalizeSubCategories(profileChange.subCategories);
  if (profileChange?.certifications !== undefined) profile.certifications = profileChange.certifications;
  if (profileChange?.education !== undefined) profile.education = profileChange.education;
  if (profileChange?.experience !== undefined) profile.experience = profileChange.experience;
  if (profileChange?.hourlyPricing !== undefined) {
    const enabled = Boolean(profileChange.hourlyPricing.enabled);
    const rate = Number(profileChange.hourlyPricing.rate ?? profile.hourlyPricing?.rate ?? 0);
    profile.set('hourlyPricing', {
      enabled,
      rate: rate > 0 ? rate : 0,
      currency: 'INR',
    });
  }
  if (profileChange?.projectPricingEnabled !== undefined) {
    profile.projectPricingEnabled = profileChange.projectPricingEnabled;
  }
  if (profileChange?.yearsOfExperience !== undefined) {
    profile.yearsOfExperience = profileChange.yearsOfExperience;
  }
  if (profileChange?.employmentPreference !== undefined) {
    profile.employmentPreference = profileChange.employmentPreference;
  }
  if (profileChange?.availabilityStatus !== undefined) {
    profile.availabilityStatus = profileChange.availabilityStatus;
  }
  if (profileChange?.expectedSalary !== undefined) {
    profile.expectedSalary = profileChange.expectedSalary;
  }
  if (profileChange?.portfolioUrl !== undefined) profile.portfolioUrl = profileChange.portfolioUrl;
  if (profileChange?.githubUrl !== undefined) profile.githubUrl = profileChange.githubUrl;

  // Recruitment profiles never carry service or hourly pricing.
  if ((profile.categories ?? []).includes(TALENT_CATEGORY)) {
    profile.set('hourlyPricing', { enabled: false, rate: 0, currency: 'INR' });
    profile.projectPricingEnabled = false;
  }

  const availability = request.availability;
  if (availability?.weeklySchedule) {
    profile.set('availability.weeklySchedule', availability.weeklySchedule);
  }
  if (availability?.vacationMode) {
    profile.set('availability.vacationMode', availability.vacationMode);
  }
  if (availability?.onlineStatus) {
    profile.set('availability.onlineStatus', availability.onlineStatus);
    userSet.isOnline = availability.onlineStatus === 'online';
  }

  if (Array.isArray(request.gigs)) {
    for (const op of request.gigs) {
      if (op.op === 'create') {
        const [gig] = await Gig.create(
          [
            {
              providerId,
              title: op.gig.title,
              category: op.gig.category,
              description: op.gig.description,
              packages: op.gig.packages,
              faqs: op.gig.faqs ?? [],
              requirements: op.gig.requirements,
              portfolioImages: [],
            },
          ],
          writeOptions(session),
        );
        interruptAt('duringApply');
        await attachProposalFiles(gig, op.addPortfolioFileIds, session);
        await gig.save(writeOptions(session));
      }
      if (op.op === 'update') {
        const gig = await bind(Gig.findOne({ _id: op.gigId, providerId }), session);
        if (!gig) throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
        for (const field of ['title', 'category', 'description', 'packages', 'faqs', 'requirements', 'isActive']) {
          if (op.gig?.[field] !== undefined) gig[field] = op.gig[field];
        }
        if (op.removePortfolioFileIds?.length) {
          const remove = new Set(op.removePortfolioFileIds.map(String));
          gig.portfolioImages = (gig.portfolioImages || []).filter((item) => !remove.has(String(item.fileId)));
          await StoredFile.updateMany(
            { _id: { $in: op.removePortfolioFileIds }, ownerId: providerId, kind: 'portfolio' },
            { $set: { kind: 'change_proposal' }, $unset: { gigId: 1 } },
            writeOptions(session),
          );
        }
        await attachProposalFiles(gig, op.addPortfolioFileIds, session);
        await gig.save(writeOptions(session));
      }
      if (op.op === 'delete') {
        const used = await bind(Project.countDocuments({ gigId: op.gigId }), session);
        if (used > 0) {
          throw new AppError('This gig is used by a project and cannot be deleted', HTTP_STATUS.CONFLICT);
        }
        const removed = await Gig.deleteOne({ _id: op.gigId, providerId }, writeOptions(session));
        if (!removed.deletedCount) throw new AppError('Gig not found', HTTP_STATUS.NOT_FOUND);
      }
    }
  }

  if (Array.isArray(request.addons)) {
    for (const op of request.addons) {
      if (op.op === 'create') {
        await ProviderAddon.create(
          [
            {
              providerId,
              category: op.addon.category,
              name: op.addon.name,
              description: op.addon.description ?? '',
              price: op.addon.price,
              priceUnit: op.addon.priceUnit ?? 'one-time',
              isActive: true,
            },
          ],
          writeOptions(session),
        );
      }
      if (op.op === 'update' || op.op === 'archive') {
        const addon = await bind(ProviderAddon.findOne({ _id: op.addonId, providerId }), session);
        if (!addon) throw new AppError('Add-on not found', HTTP_STATUS.NOT_FOUND);
        if (op.op === 'archive') addon.isActive = false;
        // Catalog add-ons are priced by the admin; only visibility is provider-controlled.
        if (!addon.catalogId) {
          if (op.addon?.category !== undefined) addon.category = op.addon.category;
          if (op.addon?.name !== undefined) addon.name = op.addon.name;
          if (op.addon?.description !== undefined) addon.description = op.addon.description;
          if (op.addon?.price !== undefined) addon.price = op.addon.price;
          if (op.addon?.priceUnit !== undefined) addon.priceUnit = op.addon.priceUnit;
        }
        if (op.addon?.isActive !== undefined) addon.isActive = op.addon.isActive;
        await addon.save(writeOptions(session));
      }
    }
  }

  await profile.save(writeOptions(session));
  if (Object.keys(userSet).length) {
    await User.updateOne({ _id: providerId }, { $set: userSet }, writeOptions(session));
  }
};

const attachProposalFiles = async (gig, fileIds = [], session) => {
  if (!fileIds?.length) return;
  const files = await bind(
    StoredFile.find({
      _id: { $in: fileIds },
      ownerId: gig.providerId,
      kind: 'change_proposal',
    }),
    session,
  );
  if (files.length !== fileIds.length) {
    throw new AppError('One or more proposal files are missing or already published.', HTTP_STATUS.CONFLICT);
  }
  for (const file of files) {
    file.kind = 'portfolio';
    file.gigId = gig._id;
    await file.save(writeOptions(session));
    gig.portfolioImages.push({
      fileId: file._id,
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
    });
  }
};

const applyOnce = async (requestId, generation, adminId, session, expectedStatus = 'pending') => {
  const request = await bind(
    ProviderProfileChangeRequest.findOne({
      _id: requestId,
      status: expectedStatus,
      generation,
    }),
    session,
  );
  if (!request) return null;

  const provider = await bind(User.findById(request.providerId), session);
  if (!provider || !isApprovedProvider(provider)) {
    throw new AppError('Only an approved provider can receive profile changes', HTTP_STATUS.CONFLICT);
  }

  await applyPayload(request.providerId, request, session);

  const bumped = await User.findOneAndUpdate(
    revisionFilter(request.providerId, request.baseRevision ?? 0),
    { $inc: { providerProfileRevision: 1 } },
    { ...writeOptions(session), new: true },
  );
  if (!bumped) {
    throw new AppError('This request is older than the approved profile', HTTP_STATUS.CONFLICT);
  }

  const approved = await ProviderProfileChangeRequest.findOneAndUpdate(
    { _id: request._id, status: expectedStatus, generation },
    {
      $set: {
        status: 'approved',
        reviewedBy: adminId,
        reviewedAt: new Date(),
        appliedAt: new Date(),
        reviewReason: '',
        recoverySnapshot: null,
      },
      $unset: { applyPhase: 1 },
      $push: {
        history: {
          generation,
          action: 'approved',
          actorId: adminId,
          summary: summarize(request),
          at: new Date(),
        },
      },
    },
    { ...writeOptions(session), new: true },
  );
  if (!approved) {
    throw new AppError('This request is no longer pending', HTTP_STATUS.CONFLICT);
  }
  return approved;
};

const captureSnapshot = async (providerId) => {
  const [user, profile, gigs, addons, files] = await Promise.all([
    User.findById(providerId).select('name avatar isOnline providerProfileRevision').lean(),
    ProviderProfile.findOne({ userId: providerId }).lean(),
    Gig.find({ providerId }).lean(),
    ProviderAddon.find({ providerId }).lean(),
    StoredFile.find({ ownerId: providerId, kind: { $in: ['portfolio', 'change_proposal'] } })
      .select('kind gigId')
      .lean(),
  ]);
  return { user, profile, gigs, addons, files };
};

const restoreSnapshot = async (snapshot) => {
  if (!snapshot?.user?._id) return;
  const revision = snapshot.user.providerProfileRevision;
  const userSet = {
    name: snapshot.user.name,
    avatar: snapshot.user.avatar || '',
    isOnline: Boolean(snapshot.user.isOnline),
  };
  const userUpdate = { $set: userSet };
  if (revision == null) userUpdate.$unset = { providerProfileRevision: 1 };
  else userSet.providerProfileRevision = revision;
  await User.updateOne({ _id: snapshot.user._id }, userUpdate);
  if (snapshot.profile?._id) {
    const current = await ProviderProfile.findById(snapshot.profile._id).select(SYSTEM_PROFILE_FIELDS.join(' ')).lean();
    const restored = { ...snapshot.profile };
    delete restored._id;
    for (const field of SYSTEM_PROFILE_FIELDS) {
      if (current && current[field] !== undefined) restored[field] = current[field];
    }
    await ProviderProfile.replaceOne({ _id: snapshot.profile._id }, restored);
  }
  await Gig.deleteMany({ providerId: snapshot.user._id });
  if (snapshot.gigs?.length) await Gig.insertMany(snapshot.gigs);
  await ProviderAddon.deleteMany({ providerId: snapshot.user._id });
  if (snapshot.addons?.length) await ProviderAddon.insertMany(snapshot.addons);
  for (const file of snapshot.files || []) {
    if (file.gigId) {
      await StoredFile.updateOne({ _id: file._id }, { $set: { kind: file.kind, gigId: file.gigId } });
    } else {
      await StoredFile.updateOne({ _id: file._id }, { $set: { kind: file.kind }, $unset: { gigId: 1 } });
    }
  }
};

const returnApplyingToPending = async (requestId, generation) => {
  await ProviderProfileChangeRequest.updateOne(
    { _id: requestId, status: 'applying', generation, appliedAt: null },
    {
      $set: { status: 'pending', recoverySnapshot: null },
      $unset: { reviewedBy: 1, reviewedAt: 1, applyPhase: 1 },
    },
  );
};

const applyWithCompensation = async (requestId, generation, adminId) => {
  const loaded = await ProviderProfileChangeRequest.findOne({
    _id: requestId,
    status: 'pending',
    generation,
  }).select('providerId');
  if (!loaded) return null;
  const snapshot = await captureSnapshot(loaded.providerId);
  interruptAt('beforeSnapshotSave');
  const staged = await ProviderProfileChangeRequest.findOneAndUpdate(
    { _id: requestId, status: 'pending', generation },
    { $set: { recoverySnapshot: snapshot } },
    { new: true },
  );
  if (!staged) return null;
  interruptAt('afterSnapshotBeforeClaim');
  const claimed = await ProviderProfileChangeRequest.findOneAndUpdate(
    { _id: requestId, status: 'pending', generation, recoverySnapshot: { $ne: null } },
    {
      $set: {
        status: 'applying',
        applyPhase: 'claimed',
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!claimed) return null;
  interruptAt('afterClaimBeforeWrite');
  const writing = await ProviderProfileChangeRequest.findOneAndUpdate(
    {
      _id: requestId,
      status: 'applying',
      generation,
      applyPhase: 'claimed',
      recoverySnapshot: { $ne: null },
    },
    { $set: { applyPhase: 'writing' } },
    { new: true },
  );
  if (!writing) {
    throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
  }
  try {
    const approved = await applyOnce(requestId, generation, adminId, null, 'applying');
    if (!approved) {
      throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
    }
    return approved;
  } catch (error) {
    if (error?.changeInterrupt) throw error;
    try {
      await restoreSnapshot(snapshot);
      await returnApplyingToPending(requestId, generation);
    } catch (restoreError) {
      console.error('profile change restore failed', restoreError);
    }
    throw error;
  }
};

const hasRecoverySnapshot = (request) => Boolean(request?.recoverySnapshot?.user?._id && request?.recoverySnapshot?.profile?._id);

export const recoverApplyingChangeRequests = async () => {
  await ProviderProfileChangeRequest.deleteMany({ status: 'draft' });
  const stuck = await ProviderProfileChangeRequest.find({ status: 'applying', appliedAt: null });
  for (const request of stuck) {
    const snapshotReady = hasRecoverySnapshot(request);
    if (!snapshotReady && request.applyPhase === 'writing') {
      console.error('profile change recovery skipped; live writes started without a snapshot', String(request._id));
      continue;
    }
    if (snapshotReady) {
      try {
        await restoreSnapshot(request.recoverySnapshot);
      } catch (error) {
        console.error('profile change recovery restore failed', error);
        continue;
      }
    }
    await returnApplyingToPending(request._id, request.generation);
  }
};

export const approveChangeRequest = async (requestId, generation, admin) => {
  const existing = await ProviderProfileChangeRequest.findById(requestId);
  if (!existing) throw new AppError('Change request not found', HTTP_STATUS.NOT_FOUND);
  if (existing.status === 'approved') {
    return { request: toChangeRequest(existing, 'admin'), changed: false };
  }
  if (existing.status !== 'pending' || existing.generation !== generation) {
    throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
  }

  const before = await ProviderProfile.findOne({ userId: existing.providerId })
    .select('availability.onlineStatus')
    .lean();
  const session = await mongoose.startSession();
  let approved;
  try {
    await session.withTransaction(async () => {
      approved = await applyOnce(requestId, generation, admin.id, session);
      if (!approved) {
        throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
      }
    });
  } catch (error) {
    if (!transactionsUnsupported(error)) throw error;
    approved = await applyWithCompensation(requestId, generation, admin.id);
    if (!approved) {
      throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
    }
  } finally {
    session.endSession();
  }

  const provider = await User.findById(existing.providerId);
  clearLandingCache();
  const nextOnline = existing.availability?.onlineStatus;
  if (nextOnline) {
    getIoOrNull()?.emit('online_status', {
      userId: String(existing.providerId),
      status: nextOnline,
    });
    if (before?.availability?.onlineStatus !== 'online' && nextOnline === 'online') {
      scheduleProviderOnlineEmails(existing.providerId);
    }
  }
  await notifySafely(provider, approved, 'change_approved');
  await auditSafely(() =>
    writeAudit({
      adminId: admin.id,
      action: 'provider_change.approve',
      targetType: 'provider_change_request',
      targetId: approved._id,
      previousState: { status: 'pending', generation },
      currentState: { status: 'approved', generation, providerApprovalStatus: 'approved' },
      metadata: { providerId: String(existing.providerId), summary: summarize(existing) },
    }),
  );
  return { request: toChangeRequest(approved, 'admin'), changed: true };
};

const decideWithoutApply = async (requestId, generation, admin, status, event, action) => {
  const updated = await ProviderProfileChangeRequest.findOneAndUpdate(
    { _id: requestId, status: 'pending', generation },
    {
      $set: {
        status,
        reviewReason: action.reason,
        reviewedBy: admin.id,
        reviewedAt: new Date(),
      },
      $push: {
        history: {
          generation,
          action: status === 'rejected' ? 'rejected' : 'changes_requested',
          actorId: admin.id,
          reason: action.reason,
          at: new Date(),
        },
      },
    },
    { new: true },
  );
  if (!updated) {
    const existing = await ProviderProfileChangeRequest.findById(requestId);
    if (!existing) throw new AppError('Change request not found', HTTP_STATUS.NOT_FOUND);
    if (existing.status === status) {
      return { request: toChangeRequest(existing, 'admin'), changed: false };
    }
    throw new AppError('This request version is no longer pending', HTTP_STATUS.CONFLICT);
  }
  const provider = await User.findById(updated.providerId);
  await notifySafely(provider, updated, event);
  await auditSafely(() =>
    writeAudit({
      adminId: admin.id,
      action: status === 'rejected' ? 'provider_change.reject' : 'provider_change.corrections',
      targetType: 'provider_change_request',
      targetId: updated._id,
      currentState: { status, generation },
      metadata: { providerId: String(updated.providerId), reason: action.reason },
    }),
  );
  return { request: toChangeRequest(updated, 'admin'), changed: true };
};

export const rejectChangeRequest = (requestId, generation, reason, admin) =>
  decideWithoutApply(requestId, generation, admin, 'rejected', 'change_rejected', { reason });

export const requestChangeCorrections = (requestId, generation, reason, admin) =>
  decideWithoutApply(
    requestId,
    generation,
    admin,
    'changes_requested',
    'change_corrections',
    { reason },
  );

export const listChangeRequests = async ({ status, page = 1 } = {}) => {
  const filter = { status: { $ne: 'draft' } };
  if (status) filter.status = status;
  const skip = (page - 1) * DISCOVERY_PAGE_SIZE;
  const [requests, total] = await Promise.all([
    ProviderProfileChangeRequest.find(filter).sort({ submittedAt: -1, _id: -1 }).skip(skip).limit(DISCOVERY_PAGE_SIZE),
    ProviderProfileChangeRequest.countDocuments(filter),
  ]);
  const providerIds = requests.map((request) => request.providerId);
  const providers = await User.find({ _id: { $in: providerIds } }).select('name email providerApprovalStatus').lean();
  const byId = new Map(providers.map((provider) => [String(provider._id), provider]));
  return {
    requests: requests.map((request) => {
      const provider = byId.get(String(request.providerId));
      return {
        ...toChangeRequest(request, 'admin'),
        providerName: provider?.name || '',
        providerEmail: provider?.email || '',
        providerApprovalStatus: provider?.providerApprovalStatus || null,
      };
    }),
    total,
    page,
    pageSize: DISCOVERY_PAGE_SIZE,
  };
};

export const getChangeRequestForAdmin = async (requestId) => {
  const request = await ProviderProfileChangeRequest.findById(requestId);
  if (!request) throw new AppError('Change request not found', HTTP_STATUS.NOT_FOUND);
  const [provider, profile, gigs, addons] = await Promise.all([
    User.findById(request.providerId).select('name email avatar role providerApprovalStatus isBanned'),
    ProviderProfile.findOne({ userId: request.providerId }),
    Gig.find({ providerId: request.providerId }).sort({ updatedAt: -1 }),
    ProviderAddon.find({ providerId: request.providerId }).sort({ category: 1, name: 1 }),
  ]);
  if (!provider) throw new AppError('Provider not found', HTTP_STATUS.NOT_FOUND);
  const safeProfile = toSafeProviderProfile(profile);
  return {
    request: toChangeRequest(request, 'admin'),
    provider: {
      id: String(provider._id),
      name: provider.name,
      email: provider.email,
      providerApprovalStatus: provider.providerApprovalStatus || null,
      isBanned: Boolean(provider.isBanned),
    },
    current: {
      name: provider.name,
      avatar: provider.avatar || '',
      bio: safeProfile?.bio || '',
      skills: safeProfile?.skills || [],
      categories: safeProfile?.categories || [],
      certifications: safeProfile?.certifications || [],
      education: safeProfile?.education || [],
      availability: safeProfile?.availability || null,
      gigs: gigs.map(toSafeGig),
      addons: addons.map(toSafeProviderAddon),
    },
  };
};

export const countPendingChangeRequests = () =>
  ProviderProfileChangeRequest.countDocuments({ status: 'pending' });
