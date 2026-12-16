import multer from 'multer';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from '../utils/AppError.js';

const MAX_PORTFOLIO_FILES = 8;
const MAX_DELIVERABLE_FILES = 8;
const MAX_CHAT_FILES = 1;
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const MAX_GALLERY_THUMBNAIL_BYTES = 8 * 1024 * 1024;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const MAX_RESUME_BYTES = 5 * 1024 * 1024;

const isAllowedStoredType = (mimetype) =>
  mimetype.startsWith('image/') ||
  mimetype === 'application/pdf' ||
  mimetype.includes('zip');

const mapMulterError = (error) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_COUNT') {
      return new AppError('Too many files', HTTP_STATUS.BAD_REQUEST);
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return new AppError('File too large', HTTP_STATUS.BAD_REQUEST);
    }

    return new AppError(error.message, HTTP_STATUS.BAD_REQUEST);
  }

  return error;
};

const createMemoryUpload = ({
  files,
  maxFileSizeBytes = MAX_FILE_SIZE_BYTES,
  imageOnly = false,
  pdfOnly = false,
}) =>
  multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: maxFileSizeBytes,
      files,
    },
    fileFilter: (_req, file, callback) => {
      const allowed = pdfOnly
        ? file.mimetype === 'application/pdf'
        : imageOnly
          ? file.mimetype.startsWith('image/')
          : isAllowedStoredType(file.mimetype);

      if (allowed) {
        callback(null, true);
        return;
      }

      callback(new AppError(pdfOnly ? 'Resume must be a PDF' : 'Invalid file type', HTTP_STATUS.BAD_REQUEST));
    },
  });

const portfolioUpload = createMemoryUpload({ files: MAX_PORTFOLIO_FILES });
const deliverableUpload = createMemoryUpload({ files: MAX_DELIVERABLE_FILES });
const chatUpload = createMemoryUpload({ files: MAX_CHAT_FILES });
const galleryThumbnailUpload = createMemoryUpload({
  files: 1,
  maxFileSizeBytes: MAX_GALLERY_THUMBNAIL_BYTES,
  imageOnly: true,
});
const avatarUpload = createMemoryUpload({
  files: 1,
  maxFileSizeBytes: MAX_AVATAR_BYTES,
  imageOnly: true,
});
const resumeUpload = createMemoryUpload({
  files: 1,
  maxFileSizeBytes: MAX_RESUME_BYTES,
  pdfOnly: true,
});

const isMultipart = (req) => String(req.headers['content-type'] || '').includes('multipart/form-data');

export const uploadPortfolioImages = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  portfolioUpload.array('portfolioImages', MAX_PORTFOLIO_FILES)(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    next();
  });
};

export const uploadDeliverableFiles = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  deliverableUpload.array('files', MAX_DELIVERABLE_FILES)(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    next();
  });
};

export const uploadGalleryThumbnail = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  galleryThumbnailUpload.single('thumbnail')(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    next();
  });
};

export const uploadAvatarImage = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  avatarUpload.single('avatar')(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    next();
  });
};

export const uploadResumeFile = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  resumeUpload.single('resume')(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    next();
  });
};

export const uploadChatAttachment = (req, res, next) => {
  if (!isMultipart(req)) {
    next();
    return;
  }

  chatUpload.single('file')(req, res, (error) => {
    if (error) {
      next(mapMulterError(error));
      return;
    }

    if (req.file && !req.body.type) {
      req.body.type = 'file';
    }

    next();
  });
};
