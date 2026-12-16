import { knownProviderApproval } from '../constants/providerApproval.js';
import { toPublicFileRef } from '../services/file.service.js';
import { maskAllLeakage } from './leakageDetection.js';

const providerApprovalFields = (user) => {
  if (user.role !== 'provider' || !knownProviderApproval(user.providerApprovalStatus)) {
    return {};
  }

  return {
    providerApprovalStatus: user.providerApprovalStatus,
    providerRejectionReason: user.providerRejectionReason || '',
  };
};

/** Stored engagement pricing with safe defaults for profiles created before hourly pricing. */
export const toSafeHourlyPricing = (pricing) => ({
  enabled: Boolean(pricing?.enabled),
  rate: Number(pricing?.rate) || 0,
  currency: pricing?.currency || 'INR',
});

/** Influencer Marketing details: accounts, deliverable prices and reach. */
export const toSafeInfluencer = (influencer) => ({
  enabled: Boolean(influencer?.enabled),
  platforms: (influencer?.platforms ?? []).map((item) => ({
    platform: item?.platform ?? '',
    handle: item?.handle ?? '',
    followers: Number(item?.followers) || 0,
  })),
  niche: influencer?.niche ?? [],
  pricing: {
    post: Number(influencer?.pricing?.post) || 0,
    reel: Number(influencer?.pricing?.reel) || 0,
    story: Number(influencer?.pricing?.story) || 0,
    ugc: Number(influencer?.pricing?.ugc) || 0,
    live: Number(influencer?.pricing?.live) || 0,
  },
  barter: Boolean(influencer?.barter),
  barterPreferences: influencer?.barterPreferences ?? '',
  engagementRate: Number(influencer?.engagementRate) || 0,
  avgReelViews: Number(influencer?.avgReelViews) || 0,
  brandCollaborations: influencer?.brandCollaborations ?? '',
});

/** Resume metadata for the candidate who owns the profile. Never public. */
export const toSafeTalentResume = (resume) => {
  if (!resume?.fileId) return null;
  return {
    id: String(resume.fileId),
    originalName: resume.originalName || 'resume.pdf',
    mimeType: resume.mimeType || 'application/pdf',
    size: Number(resume.size) || 0,
    uploadedAt: resume.uploadedAt ?? null,
  };
};

/** One hourly hiring request, including the rate snapshot taken when it was created. */
export const toSafeHourlyHiringRequest = (request, parties = {}) => {
  if (!request) {
    return null;
  }

  const source = typeof request.toObject === 'function' ? request.toObject() : request;
  const timeEntries = source.timeEntries ?? [];
  const sumHours = (entries) =>
    entries.reduce((total, entry) => total + (Number(entry.hours) || 0), 0);

  return {
    id: String(source._id),
    providerId: String(source.providerId),
    customerId: String(source.customerId),
    conversationId: source.conversationId ? String(source.conversationId) : null,
    engagementType: source.engagementType,
    hourlyRate: source.hourlyRate,
    currency: source.currency || 'INR',
    estimatedHours: source.estimatedHours,
    estimatedTotal: source.estimatedTotal,
    workDescription: source.workDescription,
    expectedDuration: source.expectedDuration,
    status: source.status,
    providerName: parties.provider?.name ?? '',
    providerAvatar: parties.provider?.avatar ?? '',
    customerName: parties.customer?.name ?? '',
    customerAvatar: parties.customer?.avatar ?? '',
    timeEntries: timeEntries.map((entry) => ({
      id: String(entry._id),
      hours: entry.hours,
      note: entry.note ?? '',
      workedOn: entry.workedOn ?? entry.submittedAt ?? null,
      status: entry.status,
      submittedAt: entry.submittedAt ?? null,
      decidedAt: entry.decidedAt ?? null,
    })),
    approvedHours: sumHours(timeEntries.filter((entry) => entry.status === 'approved')),
    submittedHours: sumHours(timeEntries),
    respondedAt: source.respondedAt ?? null,
    createdAt: source.createdAt,
    updatedAt: source.updatedAt,
  };
};

export const toSafeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  phone: user.phone ?? '',
  role: user.role,
  avatar: user.avatar,
  isVerified: user.isVerified,
  isOnline: user.isOnline,
  lastSeen: user.lastSeen,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
  ...providerApprovalFields(user),
});

export const toPublicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  avatar: user.avatar,
  role: user.role,
  isVerified: user.isVerified,
  isOnline: user.isOnline,
});

export const toSafeCustomerProfile = (profile) => {
  if (!profile) {
    return null;
  }

  return {
    id: String(profile._id),
    userId: String(profile.userId),
    companyName: profile.companyName ?? '',
    companySize: profile.companySize ?? '',
    gstNumber: profile.gstNumber ?? '',
    bio: profile.bio ?? '',
    totalSpent: profile.totalSpent ?? 0,
    projectsCount: profile.projectsCount ?? 0,
    preferredCategories: profile.preferredCategories ?? [],
    country: profile.country ?? '',
  };
};

export const toPublicCustomerProfile = (profile) => {
  if (!profile) {
    return null;
  }

  return {
    bio: profile.bio ?? '',
    companyName: profile.companyName ?? '',
  };
};

export const toSafeProviderProfile = (profile) => {
  if (!profile) {
    return null;
  }

  return {
    id: String(profile._id),
    userId: String(profile.userId),
    title: profile.title,
    location: profile.location ?? '',
    bio: profile.bio ?? '',
    skills: profile.skills ?? [],
    certifications: profile.certifications ?? [],
    education: profile.education ?? [],
    experience: profile.experience ?? [],
    categories: profile.categories ?? [],
    subCategories: profile.subCategories ?? [],
    experienceLevel: profile.experienceLevel,
    languages: profile.languages ?? [],
    portfolio: profile.portfolio ?? [],
    rating: profile.rating ?? 0,
    reviewsCount: profile.reviewsCount ?? 0,
    totalEarnings: profile.totalEarnings ?? 0,
    completedProjects: profile.completedProjects ?? 0,
    responseTime: profile.responseTime ?? 0,
    startingPrice: profile.startingPrice,
    hourlyPricing: toSafeHourlyPricing(profile.hourlyPricing),
    projectPricingEnabled: profile.projectPricingEnabled !== false,
    isAvailable: profile.isAvailable,
    availability: profile.availability ?? null,
    yearsOfExperience: profile.yearsOfExperience ?? null,
    employmentPreference: profile.employmentPreference ?? '',
    availabilityStatus: profile.availabilityStatus ?? '',
    expectedSalary: profile.expectedSalary ?? null,
    portfolioUrl: profile.portfolioUrl ?? '',
    githubUrl: profile.githubUrl ?? '',
    aiSkills: profile.aiSkills ?? [],
    startupReady: Boolean(profile.startupReady),
    laidOff: Boolean(profile.laidOff),
    currentCompany: profile.currentCompany ?? '',
    currentDesignation: profile.currentDesignation ?? '',
    pastCompanies: profile.pastCompanies ?? [],
    noticePeriod: profile.noticePeriod ?? '',
    workMode: profile.workMode ?? '',
    preferredCities: profile.preferredCities ?? [],
    openToRelocate: Boolean(profile.openToRelocate),
    influencer: toSafeInfluencer(profile.influencer),
    resume: toSafeTalentResume(profile.resume),
  };
};

export const toPublicProviderProfile = (profile) => {
  if (!profile) {
    return null;
  }

  return {
    title: profile.title,
    location: profile.location ?? '',
    bio: profile.bio ?? '',
    skills: profile.skills ?? [],
    certifications: profile.certifications ?? [],
    education: profile.education ?? [],
    experience: profile.experience ?? [],
    categories: profile.categories ?? [],
    subCategories: profile.subCategories ?? [],
    experienceLevel: profile.experienceLevel,
    languages: profile.languages ?? [],
    portfolio: profile.portfolio ?? [],
    rating: profile.rating ?? 0,
    reviewsCount: profile.reviewsCount ?? 0,
    portfolioProjects: (profile.portfolio ?? []).length,
    responseTime: profile.responseTime ?? 0,
    startingPrice: profile.startingPrice,
    hourlyPricing: toSafeHourlyPricing(profile.hourlyPricing),
    projectPricingEnabled: profile.projectPricingEnabled !== false,
    isAvailable: profile.isAvailable,
    onlineStatus: profile.availability?.onlineStatus ?? 'offline',
    yearsOfExperience: profile.yearsOfExperience ?? null,
    employmentPreference: profile.employmentPreference ?? '',
    availabilityStatus: profile.availabilityStatus ?? '',
    expectedSalary: profile.expectedSalary ?? null,
    portfolioUrl: profile.portfolioUrl ?? '',
    githubUrl: profile.githubUrl ?? '',
    aiSkills: profile.aiSkills ?? [],
    startupReady: Boolean(profile.startupReady),
    laidOff: Boolean(profile.laidOff),
    noticePeriod: profile.noticePeriod ?? '',
    workMode: profile.workMode ?? '',
    preferredCities: profile.preferredCities ?? [],
    openToRelocate: Boolean(profile.openToRelocate),
    influencer: toSafeInfluencer(profile.influencer),
    resumeAvailable: Boolean(profile.resume?.fileId),
  };
};

export const toSafeTransaction = (transaction) => {
  if (!transaction) {
    return null;
  }

  return {
    id: String(transaction._id),
    projectId: transaction.projectId ? String(transaction.projectId) : null,
    userId: String(transaction.userId),
    type: transaction.type,
    amount: transaction.amount,
    fee: transaction.fee ?? 0,
    gst: transaction.gst ?? 0,
    netAmount: transaction.netAmount,
    status: transaction.status,
    upiId: transaction.upiId ?? null,
    paymentGateway: transaction.paymentGateway ?? null,
    gatewayTransactionId: transaction.gatewayTransactionId ?? null,
    escrowStatus: transaction.escrowStatus ?? null,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  };
};

export const toSafeGig = (gig) => ({
  id: String(gig._id),
  providerId: String(gig.providerId),
  title: gig.title,
  category: gig.category,
  description: gig.description,
  portfolioImages: (gig.portfolioImages ?? []).map(toPublicFileRef).filter(Boolean),
  packages: gig.packages ?? [],
  faqs: gig.faqs ?? [],
  requirements: gig.requirements ?? '',
  isActive: gig.isActive,
  views: gig.views ?? 0,
  orders: gig.orders ?? 0,
  rating: gig.rating ?? 0,
  reviewsCount: gig.reviewsCount ?? 0,
  createdAt: gig.createdAt,
  updatedAt: gig.updatedAt,
});

const toUnreadCount = (unreadCount) => {
  if (!unreadCount) {
    return {};
  }

  if (unreadCount instanceof Map) {
    return Object.fromEntries(unreadCount);
  }

  return { ...unreadCount };
};

export const toSafeProviderAddon = (addon) => {
  if (!addon) {
    return null;
  }

  return {
    id: String(addon._id),
    providerId: String(addon.providerId),
    catalogId: addon.catalogId ? String(addon.catalogId) : null,
    category: addon.category,
    name: addon.name,
    description: addon.description ?? '',
    price: addon.price,
    priceUnit: addon.priceUnit ?? 'one-time',
    isActive: addon.isActive !== false,
    createdAt: addon.createdAt,
    updatedAt: addon.updatedAt,
  };
};

export const toSafeConversation = (conversation) => {
  if (!conversation) {
    return null;
  }

  const participants = (conversation.participants ?? []).map((participant) => {
    if (participant && typeof participant === 'object' && participant.name !== undefined) {
      return toPublicUser(participant);
    }

    return String(participant._id ?? participant);
  });

  return {
    id: String(conversation._id),
    participants,
    gigId: conversation.gigId ? String(conversation.gigId) : null,
    lastMessage: conversation.lastMessage ?? '',
    lastMessageAt: conversation.lastMessageAt,
    unreadCount: toUnreadCount(conversation.unreadCount),
    escrowStatus: conversation.escrowStatus ?? 'none',
    isBlocked: Boolean(conversation.isBlocked),
    blockedReason: conversation.blockedReason ?? '',
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
};

export const toSafeMessage = (message) => {
  if (!message) {
    return null;
  }

  const file = message.fileId
    ? toPublicFileRef({
        fileId: message.fileId,
        originalName: message.fileName,
        mimeType: message.fileMimeType,
        size: message.fileSize,
      })
    : null;

  const agreement = message.agreementData
    ? {
        ...message.agreementData.toObject?.() ?? message.agreementData,
        agreementNumber: message.agreementData.agreementNumber ?? 1,
        completedAt: message.agreementData.completedAt ?? null,
        projectId: message.agreementData.projectId ? String(message.agreementData.projectId) : null,
      }
    : null;

  return {
    id: String(message._id),
    conversationId: String(message.conversationId),
    senderId: String(message.senderId?._id ?? message.senderId),
    type: message.type,
    content: message.content,
    fileUrl: file?.url ?? null,
    fileName: message.fileName ?? null,
    file,
    agreement,
    agreementId: message.agreementId ? String(message.agreementId) : null,
    agreementNumber: message.agreementNumber ?? message.agreementData?.agreementNumber ?? null,
    deliverable: message.deliverableData
      ? {
          ...message.deliverableData,
          files: (message.deliverableData.files ?? []).map(toPublicFileRef).filter(Boolean),
        }
      : null,
    escrow: message.escrowData ?? null,
    isMasked: Boolean(message.isMasked),
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
  };
};

export const toSafeProject = (project) => {
  if (!project) {
    return null;
  }

  return {
    id: String(project._id),
    customerId: String(project.customerId),
    providerId: String(project.providerId),
    gigId: project.gigId ? String(project.gigId) : null,
    conversationId: String(project.conversationId),
    agreementNumber: project.agreementNumber ?? 1,
    agreementId: project.agreementId ? String(project.agreementId) : null,
    title: project.title,
    scope: project.scope,
    deliverables: project.deliverables ?? [],
    deliverablesHistory: (project.deliverablesHistory ?? []).map((entry) => ({
      files: (entry.files ?? []).map(toPublicFileRef).filter(Boolean),
      message: entry.message,
      submittedAt: entry.submittedAt,
      status: entry.status,
    })),
    fixedPrice: project.fixedPrice,
    basePrice: project.basePrice ?? project.fixedPrice,
    addons: (project.addons ?? []).map((addon) => ({
      kind: addon.kind ?? 'catalog',
      name: addon.name,
      description: addon.description ?? '',
      price: addon.price,
      quantity: addon.quantity ?? 1,
    })),
    timelineDays: project.timelineDays,
    revisionsAllowed: project.revisionsAllowed ?? 0,
    revisionsUsed: project.revisionsUsed ?? 0,
    status: project.status,
    workStartedAt: project.workStartedAt ?? null,
    progress: project.progress ?? 0,
    deadline: project.deadline,
    approvedAt: project.approvedAt ?? null,
    completedAt: project.completedAt ?? null,
    escrow: {
      amount: project.escrow?.amount ?? project.fixedPrice,
      fee: project.escrow?.fee ?? null,
      gst: project.escrow?.gst ?? null,
      net: project.escrow?.net ?? null,
      status: project.escrow?.status ?? 'pending',
      fundedAt: project.escrow?.fundedAt ?? null,
      releasedAt: project.escrow?.releasedAt ?? null,
    },
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
};

export const toSafeProjectHandoff = toSafeProject;

export const toSafeDispute = (dispute) => {
  if (!dispute) {
    return null;
  }

  return {
    id: String(dispute._id),
    projectId: String(dispute.projectId),
    raisedBy: String(dispute.raisedBy),
    reason: dispute.reason,
    description: dispute.description,
    status: dispute.status,
    resolution: dispute.resolution ?? '',
    createdAt: dispute.createdAt,
    updatedAt: dispute.updatedAt,
  };
};

export const toSafeReview = (review) => {
  if (!review) {
    return null;
  }

  return {
    id: String(review._id),
    projectId: String(review.projectId),
    customerId: String(review.customerId),
    providerId: String(review.providerId),
    rating: review.rating,
    comment: review.comment ?? '',
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
};

export const toAdminUser = (user) => {
  if (!user) {
    return null;
  }

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatar: user.avatar ?? '',
    isVerified: Boolean(user.isVerified),
    isOnline: Boolean(user.isOnline),
    isBanned: Boolean(user.isBanned),
    bannedReason: user.bannedReason ?? '',
    moderationStatus: user.moderationStatus || 'active',
    ...(user.role === 'provider'
      ? {
          providerApprovalStatus: knownProviderApproval(user.providerApprovalStatus)
            ? user.providerApprovalStatus
            : null,
          providerRejectionReason: user.providerRejectionReason || '',
        }
      : {}),
    lastSeen: user.lastSeen,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export const toAdminEscrow = (escrow) => {
  if (!escrow) {
    return null;
  }

  return {
    id: String(escrow._id),
    projectId: String(escrow.projectId),
    customerId: String(escrow.customerId),
    providerId: String(escrow.providerId),
    amount: escrow.amount,
    fee: escrow.fee ?? null,
    gst: escrow.gst ?? null,
    net: escrow.net ?? null,
    status: escrow.status,
    lockedAt: escrow.lockedAt ?? null,
    releaseAt: escrow.releaseAt ?? null,
    disputeId: escrow.disputeId ? String(escrow.disputeId) : null,
    createdAt: escrow.createdAt,
    updatedAt: escrow.updatedAt,
  };
};

export const toAdminLeakageLog = (log) => {
  if (!log) {
    return null;
  }

  const reasonByType = {
    phone: 'PHONE_NUMBER',
    email: 'EMAIL_ADDRESS',
    upi: 'UPI_ID',
    link: 'EXTERNAL_LINK',
  };

  return {
    id: String(log._id),
    conversationId: log.conversationId ? String(log.conversationId) : null,
    messageId: null,
    senderId: log.senderId ? String(log.senderId) : null,
    detectedType: log.detectedType ?? null,
    reasonCode: log.reasonCode || reasonByType[log.detectedType] || '',
    maskedContent: maskAllLeakage(log.maskedContent || ''),
    action: log.action,
    deliveryBlocked: log.deliveryBlocked ?? log.action === 'blocked',
    accountBlocked: Boolean(log.accountBlocked),
    source: log.source || 'automatic',
    createdAt: log.createdAt,
    updatedAt: log.updatedAt,
  };
};

export const toAdminDispute = (dispute) => {
  if (!dispute) {
    return null;
  }

  return {
    id: String(dispute._id),
    projectId: String(dispute.projectId),
    raisedBy: String(dispute.raisedBy),
    reason: dispute.reason,
    description: dispute.description,
    status: dispute.status,
    resolution: dispute.resolution ?? '',
    createdAt: dispute.createdAt,
    updatedAt: dispute.updatedAt,
  };
};

export const toDiscoveryProvider = (profile, user) => ({
  id: String(user._id),
  name: user.name,
  avatar: user.avatar,
  isVerified: user.isVerified,
  title: profile.title,
  location: profile.location ?? '',
  bio: profile.bio ?? '',
  skills: profile.skills ?? [],
  categories: profile.categories ?? [],
  subCategories: profile.subCategories ?? [],
  rating: profile.rating ?? 0,
  reviewsCount: profile.reviewsCount ?? 0,
  totalEarnings: profile.totalEarnings ?? 0,
  portfolioProjects: (profile.portfolio ?? []).length,
  startingPrice: profile.startingPrice,
  hourlyPricing: toSafeHourlyPricing(profile.hourlyPricing),
  projectPricingEnabled: profile.projectPricingEnabled !== false,
  onlineStatus: profile.availability?.onlineStatus ?? 'offline',
  yearsOfExperience: profile.yearsOfExperience ?? null,
  employmentPreference: profile.employmentPreference ?? '',
  availabilityStatus: profile.availabilityStatus ?? '',
  expectedSalary: profile.expectedSalary ?? null,
  portfolioUrl: profile.portfolioUrl ?? '',
  githubUrl: profile.githubUrl ?? '',
  experience: profile.experience ?? [],
  resumeAvailable: Boolean(profile.resume?.fileId),
});

