import { randomBytes } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import mongoose from 'mongoose';
import { getGridFSBucket } from '../config/gridfs.js';
import { env } from '../config/env.js';
import { getS3Client, getStorageBucket } from '../config/storage.js';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const sanitizeFileName = (name) => String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');

const toBuffer = async (body) => {
  if (!body) {
    return Buffer.alloc(0);
  }

  if (Buffer.isBuffer(body)) {
    return body;
  }

  if (typeof body.transformToByteArray === 'function') {
    return Buffer.from(await body.transformToByteArray());
  }

  const chunks = [];
  for await (const chunk of body) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks);
};

// ---------------------------------------------------------------------------
// AWS S3 — kept intact; active only when STORAGE_PROVIDER=s3
// ---------------------------------------------------------------------------

const uploadToS3 = async (files, { prefix = 'upload', ownerId } = {}) => {
  const client = getS3Client();
  const bucket = getStorageBucket();
  const uploaded = [];

  for (const file of files) {
    const safeName = sanitizeFileName(file.originalname);
    const key = `sharework/${prefix}/${ownerId || 'anon'}/${Date.now()}-${randomBytes(8).toString('hex')}-${safeName}`;

    try {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: file.buffer,
          ContentType: file.mimetype,
        }),
      );
    } catch {
      throw new AppError('File upload failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }

    uploaded.push({
      storageKey: key,
      gridfsId: null,
      originalName: file.originalname || safeName,
      mimeType: file.mimetype,
      size: Number(file.size || file.buffer?.length || 0),
    });
  }

  return uploaded;
};

const downloadFromS3 = async (storageKey) => {
  const client = getS3Client();
  const bucket = getStorageBucket();

  try {
    const result = await client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: storageKey,
      }),
    );
    return toBuffer(result.Body);
  } catch {
    throw new AppError('File download failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// ---------------------------------------------------------------------------
// MongoDB GridFS — active when STORAGE_PROVIDER=mongodb (default)
// ---------------------------------------------------------------------------

/**
 * Uploads each file buffer to GridFS using a randomly generated filename.
 * The original filename is never used as the GridFS filename to prevent
 * path-traversal and enumeration attacks.
 */
const uploadToGridFS = async (files, { prefix = 'upload', ownerId } = {}) => {
  const bucket = getGridFSBucket();
  const uploaded = [];

  for (const file of files) {
    // Random internal filename — never the user-supplied name.
    const storedName = randomBytes(16).toString('hex');

    const gridfsId = await new Promise((resolve, reject) => {
      const uploadStream = bucket.openUploadStream(storedName, {
        contentType: file.mimetype,
        metadata: {
          prefix,
          ownerId: String(ownerId || 'anon'),
          originalName: file.originalname || 'file',
        },
      });

      uploadStream.on('error', (err) => reject(err));
      uploadStream.on('finish', () => resolve(uploadStream.id));

      // Write the multer buffer directly into the GridFS writable stream.
      uploadStream.end(file.buffer);
    }).catch(() => {
      throw new AppError('File upload failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
    });

    uploaded.push({
      storageKey: null,   // not an S3 file
      gridfsId,
      originalName: file.originalname || 'file',
      mimeType: file.mimetype,
      size: Number(file.size || file.buffer?.length || 0),
    });
  }

  return uploaded;
};

/**
 * Downloads a GridFS file to an in-memory Buffer.
 * Throws AppError NOT_FOUND when the file does not exist in GridFS.
 */
const downloadFromGridFS = async (gridfsId) => {
  const bucket = getGridFSBucket();
  const oid = new mongoose.Types.ObjectId(String(gridfsId));
  const stream = bucket.openDownloadStream(oid);

  try {
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (err) {
    const msg = String(err?.message || '');
    if (
      msg.includes('FileNotFound') ||
      err?.code === 'ENOENT' ||
      msg.toLowerCase().includes('not found')
    ) {
      throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
    }
    throw new AppError('File download failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// ---------------------------------------------------------------------------
// Public GridFS helpers used by the file controller for direct streaming
// ---------------------------------------------------------------------------

/**
 * Returns a Readable stream for a GridFS file.
 * The caller is responsible for attaching an 'error' listener before piping.
 */
export const getGridFSDownloadStream = (gridfsId) => {
  const bucket = getGridFSBucket();
  const oid = new mongoose.Types.ObjectId(String(gridfsId));
  return bucket.openDownloadStream(oid);
};

/**
 * Permanently deletes a file from GridFS.
 * Throws AppError INTERNAL_SERVER_ERROR if the deletion fails.
 */
export const deleteFromGridFS = async (gridfsId) => {
  const bucket = getGridFSBucket();
  const oid = new mongoose.Types.ObjectId(String(gridfsId));
  try {
    await bucket.delete(oid);
  } catch {
    throw new AppError('File deletion failed', HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
};

// ---------------------------------------------------------------------------
// Pluggable handler state (used by tests to inject mocks)
// ---------------------------------------------------------------------------

const defaultUploader = () =>
  env.STORAGE_PROVIDER === 's3' ? uploadToS3 : uploadToGridFS;

let fileUploader = defaultUploader();
let fileDownloader = downloadFromS3; // S3 legacy downloader; GridFS path bypasses this

// ---------------------------------------------------------------------------
// Public upload / download interface
// ---------------------------------------------------------------------------

export const uploadFiles = async (files = [], options = {}) => {
  if (!files.length) {
    return [];
  }
  return fileUploader(files, options);
};

export const downloadFileBuffer = async (storageKey) => {
  if (!storageKey) {
    throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
  }
  return fileDownloader(storageKey);
};

export const downloadGridFSBuffer = async (gridfsId) => {
  if (!gridfsId) {
    throw new AppError('File not found', HTTP_STATUS.NOT_FOUND);
  }
  return downloadFromGridFS(gridfsId);
};

export const uploadPortfolioImages = async (files = [], options = {}) =>
  uploadFiles(files, { ...options, prefix: options.prefix || 'portfolio' });

// ---------------------------------------------------------------------------
// Test / override hooks (unchanged public API surface)
// ---------------------------------------------------------------------------

export const setFileUploader = (uploader) => {
  fileUploader = uploader;
};

export const setFileDownloader = (downloader) => {
  fileDownloader = downloader;
};

export const setPortfolioUploader = (uploader) => {
  fileUploader = uploader;
};

export const resetPortfolioUploader = () => {
  fileUploader = defaultUploader();
  fileDownloader = downloadFromS3;
};

export const resetFileHandlers = () => {
  fileUploader = defaultUploader();
  fileDownloader = downloadFromS3;
};
