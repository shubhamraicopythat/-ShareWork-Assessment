import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as userService from '../services/user.service.js';
import { persistUploads } from '../services/file.service.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getMe = asyncHandler(async (req, res) => {
  const result = await userService.getCurrentUser(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const updateMe = asyncHandler(async (req, res) => {
  const result = await userService.updateCurrentUser(req.user.id, req.body);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const uploadResume = asyncHandler(async (req, res) => {
  const result = await userService.saveTalentResume(req.user.id, req.file);

  res.status(HTTP_STATUS.CREATED).json({ success: true, ...result });
});

export const deleteResume = asyncHandler(async (req, res) => {
  const result = await userService.removeTalentResume(req.user.id);

  res.status(HTTP_STATUS.OK).json({ success: true, ...result });
});

export const listDismissedNotices = asyncHandler(async (req, res) => {
  const result = await userService.listDismissedNotices(req.user.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const dismissNotice = asyncHandler(async (req, res) => {
  const result = await userService.dismissNotice(req.user.id, req.body.key);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

/**
 * POST /api/users/me/avatar
 *
 * Stores an uploaded profile picture and returns its public URL. The picture is
 * not applied to the account here: the profile form saves it with the rest of
 * the profile, so approved providers still go through change review.
 */
export const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Choose a picture to upload', HTTP_STATUS.BAD_REQUEST);
  }

  const [stored] = await persistUploads({
    files: [req.file],
    ownerId: req.user.id,
    kind: 'avatar',
  });

  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto || req.protocol;
  const avatar = `${protocol}://${req.get('host')}/api/files/${stored.fileId}`;

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    avatar,
    fileId: String(stored.fileId),
  });
});

export const getProfile = asyncHandler(async (req, res) => {
  const result = await userService.getPublicProfile(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
