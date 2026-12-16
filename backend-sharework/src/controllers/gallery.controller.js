import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as galleryService from '../services/gallery.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listPublicGalleryProjects = asyncHandler(async (req, res) => {
  const result = await galleryService.listGalleryProjects({
    query: req.query,
    viewer: req.user,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getPublicGalleryProject = asyncHandler(async (req, res) => {
  const project = await galleryService.getGalleryProject(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    project,
  });
});

export const listLikedGalleryProjects = asyncHandler(async (req, res) => {
  const result = await galleryService.listGalleryProjects({
    query: req.query,
    viewer: req.user,
    likedOnly: true,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const likeGalleryProject = asyncHandler(async (req, res) => {
  const result = await galleryService.likeGalleryProject(req.user.id, req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const unlikeGalleryProject = asyncHandler(async (req, res) => {
  const result = await galleryService.unlikeGalleryProject(req.user.id, req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const listAdminGalleryProjects = asyncHandler(async (req, res) => {
  const result = await galleryService.listGalleryProjects({
    query: req.query,
    viewer: req.user,
    forAdmin: true,
  });

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getAdminGalleryProject = asyncHandler(async (req, res) => {
  const project = await galleryService.getAdminGalleryProject(req.params.id);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    project,
  });
});

export const createGalleryProject = asyncHandler(async (req, res) => {
  const result = await galleryService.createGalleryProject(req.body, req.user);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const updateGalleryProject = asyncHandler(async (req, res) => {
  const result = await galleryService.updateGalleryProject(
    req.params.id,
    req.body,
    req.user,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const setGalleryProjectStatus = asyncHandler(async (req, res) => {
  const result = await galleryService.setGalleryProjectStatus(
    req.params.id,
    req.body.status,
    req.user,
  );

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const deleteGalleryProject = asyncHandler(async (req, res) => {
  const result = await galleryService.deleteGalleryProject(req.params.id, req.user);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const uploadGalleryThumbnail = asyncHandler(async (req, res) => {
  const result = await galleryService.uploadGalleryThumbnail(req.user.id, req.file);

  res.status(HTTP_STATUS.CREATED).json({
    success: true,
    ...result,
  });
});

export const listGalleryProvidersForAdmin = asyncHandler(async (req, res) => {
  const result = await galleryService.listGalleryProvidersForAdmin(req.query);

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});

export const getGalleryStats = asyncHandler(async (_req, res) => {
  const result = await galleryService.getGalleryStats();

  res.status(HTTP_STATUS.OK).json({
    success: true,
    ...result,
  });
});
