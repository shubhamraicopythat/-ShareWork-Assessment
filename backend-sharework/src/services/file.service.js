import { HTTP_STATUS } from '../constants/httpStatus.js';
import Conversation from '../models/Conversation.js';
import Project from '../models/Project.js';
import StoredFile from '../models/StoredFile.js';
import User from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { validateFileContent } from '../utils/fileValidation.js';
import { assertLiveProviderWrite } from './providerProfileLock.js';
import {
  deleteFromGridFS,
  downloadFileBuffer,
  downloadGridFSBuffer,
  uploadFiles,
} from './storage.service.js';

export const toPublicFileRef = (item) => {
  if (!item || typeof item === 'string') {
    return null;
  }

  const fileId = item.fileId ?? item._id ?? item.id;
  if (!fileId) {
    return null;
  }

  return {
    id: String(fileId),
    originalName: item.originalName ?? 'file',
    mimeType: item.mimeType ?? 'application/octet-stream',
    size: Number(item.size || 0),
    url: `/api/files/${fileId}`,
  };
};

export const persistUploads = async ({
  files = [],
  ownerId,
  kind,
  projectId,
  conversationId,
  gigId,
}) => {
  if (!files.length) {
    return [];
  }

  // Validate every file by inspecting binary magic bytes before any upload.
  // This catches spoofed extensions and mismatched Content-Type headers.
  for (const file of files) {
    validateFileContent(file.buffer, file.mimetype);
  }

  const uploaded = await uploadFiles(files, { prefix: kind, ownerId });

  const docs = await StoredFile.create(
    uploaded.map((item) => {
      const doc = {
        ownerId,
        kind,
        projectId,
        conversationId,
        gigId,
        originalName: item.originalName,
        mimeType: item.mimeType,
        size: item.size,
      };
      // Only set storageKey when present (S3 path) so GridFS documents
      // don't store a null that would collide with the sparse unique index.
      if (item.storageKey) doc.storageKey = item.storageKey;
      if (item.gridfsId) doc.gridfsId = item.gridfsId;
      return doc;
    }),
  );

  return docs.map((doc) => ({
    fileId: doc._id,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    size: doc.size,
  }));
};

const isParticipant = (ids, userId) =>
  (ids || []).some((id) => String(id?._id ?? id) === String(userId));

export const authorizeStoredFile = async (file, user) => {
  if (!file) {
    throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
  }

  if (file.kind === 'change_proposal') {
    if (user?.role === 'admin' || String(file.ownerId) === String(user?.id)) {
      return file;
    }
    throw new AppError(user?.id ? 'Forbidden' : 'Authentication required', user?.id ? HTTP_STATUS.FORBIDDEN : HTTP_STATUS.UNAUTHORIZED);
  }

  // Profile pictures, portfolio images and gallery thumbnails are public images.
  if (file.kind === 'portfolio' || file.kind === 'gallery_thumbnail' || file.kind === 'avatar') {
    return file;
  }

  if (!user?.id) {
    throw new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED);
  }

  if (String(file.ownerId) === String(user.id)) {
    return file;
  }

  // Resumes are hiring data: only authenticated customers and admins may read
  // another candidate's resume. It is never served as a public portfolio file.
  if (file.kind === 'resume') {
    if (user.role === 'customer' || user.role === 'admin') {
      return file;
    }
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  if (file.kind === 'deliverable') {
    const project = await Project.findById(file.projectId).select('customerId providerId');
    if (
      project &&
      (String(project.customerId) === String(user.id) || String(project.providerId) === String(user.id))
    ) {
      return file;
    }
  }

  if (file.kind === 'attachment') {
    const conversation = await Conversation.findById(file.conversationId).select('participants');
    if (conversation && isParticipant(conversation.participants, user.id)) {
      return file;
    }
  }

  throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
};

/**
 * Fetches a StoredFile by ID and enforces access rules.
 * Returns the file document only — does not download the binary content.
 * Used by the download controller so it can choose between streaming and buffering.
 */
export const findAndAuthorizeFile = async (fileId, user) => {
  const file = await StoredFile.findById(fileId);
  if (!file) {
    throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
  }
  await authorizeStoredFile(file, user);
  return file;
};

/**
 * Fetches, authorises, and downloads a stored file to an in-memory Buffer.
 * Routes to GridFS or S3 automatically based on which reference field is set.
 */
export const loadAuthorizedFile = async (fileId, user) => {
  const file = await findAndAuthorizeFile(fileId, user);

  const buffer = file.gridfsId
    ? await downloadGridFSBuffer(file.gridfsId)
    : await downloadFileBuffer(file.storageKey);

  return { file, buffer };
};

/**
 * Deletes a stored file from GridFS (and/or the StoredFile document).
 * Only the file owner may delete.
 * S3-backed files: the StoredFile document is removed but the S3 object is
 * left in place (no AWS DeleteObject call) to avoid accidental data loss
 * while the S3 path is disabled.
 */
export const deleteStoredFile = async (fileId, user) => {
  const file = await StoredFile.findById(fileId);
  if (!file) {
    throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
  }

  if (!user?.id || String(file.ownerId) !== String(user.id)) {
    throw new AppError('Forbidden', HTTP_STATUS.FORBIDDEN);
  }

  if (file.kind === 'portfolio') {
    const owner = await User.findById(file.ownerId).select('role providerApprovalStatus');
    assertLiveProviderWrite(owner);
  }

  if (file.gridfsId) {
    await deleteFromGridFS(file.gridfsId);
  }
  // S3 deletion is intentionally omitted (AWS path is inactive).

  await StoredFile.deleteOne({ _id: file._id });
};
