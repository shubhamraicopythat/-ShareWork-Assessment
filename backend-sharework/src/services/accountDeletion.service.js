import AdminUser from '../models/AdminUser.js';
import ConnectionRequest from '../models/ConnectionRequest.js';
import ConnectionRequestNotification from '../models/ConnectionRequestNotification.js';
import Conversation from '../models/Conversation.js';
import CustomerProfile from '../models/CustomerProfile.js';
import Dispute from '../models/Dispute.js';
import Escrow from '../models/Escrow.js';
import FirstContactEmail from '../models/FirstContactEmail.js';
import GalleryLike from '../models/GalleryLike.js';
import GalleryProject from '../models/GalleryProject.js';
import GatewayOrder from '../models/GatewayOrder.js';
import Gig from '../models/Gig.js';
import LeakageLog from '../models/LeakageLog.js';
import Message from '../models/Message.js';
import ModerationAlert from '../models/ModerationAlert.js';
import ModerationIncident from '../models/ModerationIncident.js';
import Notification from '../models/Notification.js';
import Project from '../models/Project.js';
import ProviderAddon from '../models/ProviderAddon.js';
import ProviderApprovalNotice from '../models/ProviderApprovalNotice.js';
import ProviderOnlineNotification from '../models/ProviderOnlineNotification.js';
import ProviderProfile from '../models/ProviderProfile.js';
import ProviderProfileChangeRequest from '../models/ProviderProfileChangeRequest.js';
import ResumedConversationEmail from '../models/ResumedConversationEmail.js';
import Review from '../models/Review.js';
import StoredFile from '../models/StoredFile.js';
import Transaction from '../models/Transaction.js';
import User from '../models/User.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';
import { writeAudit } from './audit.service.js';
import { deleteFromGridFS } from './storage.service.js';

const DELETABLE_ROLES = ['customer', 'provider'];
/** Work that has not finished yet; deleting it also destroys its money trail. */
const LIVE_PROJECT_STATUSES = ['escrow_funded', 'in_progress', 'delivered', 'disputed'];
const OPEN_DISPUTE_STATUSES = ['open', 'in_review'];

const loadTarget = async (userId) => {
  const user = await User.findById(userId);
  if (!user || !DELETABLE_ROLES.includes(user.role)) {
    throw new AppError('User not found', HTTP_STATUS.NOT_FOUND);
  }
  return user;
};

const collectScope = async (userId) => {
  const [projects, conversations] = await Promise.all([
    Project.find({ $or: [{ customerId: userId }, { providerId: userId }] })
      .select('_id title status')
      .lean(),
    Conversation.find({ participants: userId }).select('_id').lean(),
  ]);

  return {
    projects,
    projectIds: projects.map((project) => project._id),
    conversationIds: conversations.map((conversation) => conversation._id),
  };
};

/**
 * Live money and unfinished work are the only things that block a deletion.
 * An admin can still force it, but the console asks a second time first.
 */
const collectBlockers = async (userId, scope) => {
  const { projectIds, projects } = scope;
  const blockers = [];

  const liveProjects = projects.filter((project) => LIVE_PROJECT_STATUSES.includes(project.status));
  if (liveProjects.length > 0) {
    blockers.push({
      code: 'live_projects',
      message: `${liveProjects.length} project(s) are still active: ${liveProjects
        .slice(0, 5)
        .map((project) => project.title)
        .join(', ')}.`,
      count: liveProjects.length,
    });
  }

  if (projectIds.length > 0) {
    const [lockedEscrows, openDisputes] = await Promise.all([
      Escrow.find({ projectId: { $in: projectIds }, status: 'locked' })
        .select('amount')
        .lean(),
      Dispute.countDocuments({ projectId: { $in: projectIds }, status: { $in: OPEN_DISPUTE_STATUSES } }),
    ]);

    if (lockedEscrows.length > 0) {
      const held = lockedEscrows.reduce((sum, escrow) => sum + (Number(escrow.amount) || 0), 0);
      blockers.push({
        code: 'escrow_locked',
        message: `₹${held.toLocaleString('en-IN')} is still held in escrow across ${lockedEscrows.length} project(s).`,
        count: lockedEscrows.length,
      });
    }
    if (openDisputes > 0) {
      blockers.push({
        code: 'open_disputes',
        message: `${openDisputes} dispute(s) are still open.`,
        count: openDisputes,
      });
    }
  }

  const pendingWithdrawals = await Transaction.countDocuments({
    userId,
    type: 'withdrawal',
    status: 'pending',
  });
  if (pendingWithdrawals > 0) {
    blockers.push({
      code: 'pending_withdrawals',
      message: `${pendingWithdrawals} withdrawal request(s) are still pending.`,
      count: pendingWithdrawals,
    });
  }

  return blockers;
};

const collectCounts = async (userId, scope) => {
  const { projectIds, conversationIds } = scope;
  const projectFilter = { $in: projectIds };
  const conversationFilter = { $in: conversationIds };

  const [
    gigs,
    addons,
    reviews,
    projectCount,
    transactions,
    conversations,
    messages,
    files,
    connectionRequests,
    galleryProjects,
    notifications,
    changeRequests,
    moderationIncidents,
  ] = await Promise.all([
    Gig.countDocuments({ providerId: userId }),
    ProviderAddon.countDocuments({ providerId: userId }),
    Review.countDocuments({ $or: [{ customerId: userId }, { providerId: userId }] }),
    Project.countDocuments({ _id: projectFilter }),
    Transaction.countDocuments({ $or: [{ projectId: projectFilter }, { userId }] }),
    Conversation.countDocuments({ participants: userId }),
    Message.countDocuments({
      $or: [{ conversationId: conversationFilter }, { senderId: userId }],
    }),
    StoredFile.countDocuments({
      $or: [{ ownerId: userId }, { conversationId: conversationFilter }],
    }),
    ConnectionRequest.countDocuments({ $or: [{ customerId: userId }, { providerId: userId }] }),
    GalleryProject.countDocuments({ providerId: userId }),
    Notification.countDocuments({ userId }),
    ProviderProfileChangeRequest.countDocuments({ providerId: userId }),
    ModerationIncident.countDocuments({
      $or: [{ userId }, { customerId: userId }, { providerId: userId }, { initiatorId: userId }],
    }),
  ]);

  return {
    projects: projectCount,
    transactions,
    gigs,
    addons,
    reviews,
    conversations,
    messages,
    files,
    connectionRequests,
    galleryProjects,
    notifications,
    changeRequests,
    moderationIncidents,
  };
};

/** What will be removed, and what still blocks the deletion. */
export const previewUserDeletion = async (userId) => {
  const user = await loadTarget(userId);
  const scope = await collectScope(userId);
  const [blockers, counts] = await Promise.all([collectBlockers(userId, scope), collectCounts(userId, scope)]);

  return {
    user: {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
    },
    blockers,
    counts,
  };
};

const deleteFiles = async (filter) => {
  const files = await StoredFile.find(filter).select('_id gridfsId').lean();
  const removedBlobs = await Promise.allSettled(
    files.filter((file) => file.gridfsId).map((file) => deleteFromGridFS(file.gridfsId)),
  );
  // A blob that is already gone must not block removing the account.
  const blobFailures = removedBlobs.filter((result) => result.status === 'rejected').length;
  if (files.length > 0) {
    await StoredFile.deleteMany({ _id: { $in: files.map((file) => file._id) } });
  }
  return { files: files.length, blobFailures };
};

/**
 * Permanently removes a customer or provider and everything attached to them:
 * profiles, gigs, add-ons, projects, escrow and ledger rows, disputes, reviews,
 * conversations and messages, uploads, notifications, and moderation records.
 * Admin audit entries are kept on purpose so the deletion itself stays auditable.
 */
export const deleteUserAccount = async (userId, { force = false, reason = '' } = {}, actor) => {
  const user = await loadTarget(userId);
  const scope = await collectScope(userId);
  const blockers = await collectBlockers(userId, scope);

  if (blockers.length > 0 && !force) {
    throw new AppError(
      'This user still has live money or active work. Resolve those first, or delete anyway.',
      HTTP_STATUS.CONFLICT,
      blockers,
    );
  }

  const counts = await collectCounts(userId, scope);
  const snapshot = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone ?? '',
    role: user.role,
    createdAt: user.createdAt,
  };

  await writeAudit({
    adminId: actorId(actor),
    action: 'user.delete',
    targetType: 'user',
    targetId: user._id,
    previousState: { user: snapshot, counts, blockers },
    currentState: { deleted: true, force: Boolean(force), reason },
    metadata: { reason },
  });

  const { projectIds, conversationIds } = scope;
  const projectFilter = { $in: projectIds };
  const conversationFilter = { $in: conversationIds };

  const fileResult = await deleteFiles({
    $or: [{ ownerId: userId }, { conversationId: conversationFilter }],
  });

  // Money and work attached to the user's projects.
  if (projectIds.length > 0) {
    await Promise.all([
      Escrow.deleteMany({ projectId: projectFilter }),
      GatewayOrder.deleteMany({ projectId: projectFilter }),
      Dispute.deleteMany({ projectId: projectFilter }),
      Review.deleteMany({ projectId: projectFilter }),
      Transaction.deleteMany({ projectId: projectFilter }),
    ]);
    await Project.deleteMany({ _id: projectFilter });
  }

  // Messages and chats the user took part in.
  await Message.deleteMany({
    $or: [{ conversationId: conversationFilter }, { senderId: userId }],
  });
  await Conversation.deleteMany({ _id: conversationFilter });

  // Connection-request emails belong to a request that is about to disappear.
  const requestIds = await ConnectionRequest.find({ $or: [{ customerId: userId }, { providerId: userId }] })
    .select('_id')
    .lean();
  await ConnectionRequestNotification.deleteMany({
    $or: [
      { recipientId: userId },
      { requestId: { $in: requestIds.map((request) => request._id) } },
    ],
  });

  await Promise.all([
    Transaction.deleteMany({ userId }),
    Review.deleteMany({ $or: [{ customerId: userId }, { providerId: userId }] }),
    Gig.deleteMany({ providerId: userId }),
    ProviderAddon.deleteMany({ providerId: userId }),
    ProviderProfile.deleteOne({ userId }),
    CustomerProfile.deleteOne({ userId }),
    ProviderProfileChangeRequest.deleteMany({ providerId: userId }),
    GalleryProject.deleteMany({ providerId: userId }),
    GalleryLike.deleteMany({ customerId: userId }),
    ConnectionRequest.deleteMany({ $or: [{ customerId: userId }, { providerId: userId }] }),
    FirstContactEmail.deleteMany({ $or: [{ customerId: userId }, { providerId: userId }] }),
    ResumedConversationEmail.deleteMany({ $or: [{ senderId: userId }, { recipientId: userId }] }),
    ProviderApprovalNotice.deleteMany({ $or: [{ providerId: userId }, { recipientId: userId }] }),
    ProviderOnlineNotification.deleteMany({ $or: [{ providerId: userId }, { recipientId: userId }] }),
    ModerationAlert.deleteMany({ $or: [{ providerId: userId }, { recipientId: userId }] }),
    ModerationIncident.deleteMany({
      $or: [{ userId }, { customerId: userId }, { providerId: userId }, { initiatorId: userId }],
    }),
    LeakageLog.deleteMany({ senderId: userId }),
    Notification.deleteMany({ userId }),
    AdminUser.deleteMany({ userId }),
  ]);

  await User.deleteOne({ _id: user._id });

  return {
    deleted: true,
    user: snapshot,
    removed: { ...counts, files: fileResult.files },
  };
};

function actorId(actor) {
  return actor?._id ?? actor?.id ?? null;
}
