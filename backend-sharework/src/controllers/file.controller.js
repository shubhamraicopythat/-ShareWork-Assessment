import { HTTP_STATUS } from '../constants/httpStatus.js';
import { getGridFSDownloadStream } from '../services/storage.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { deleteStoredFile, findAndAuthorizeFile, loadAuthorizedFile } from '../services/file.service.js';

const contentDisposition = (file) => {
  const safe = String(file.originalName || 'file').replace(/[\r\n"]/g, '_');
  const inline = String(file.mimeType || '').startsWith('image/');
  return `${inline ? 'inline' : 'attachment'}; filename="${safe}"`;
};

/**
 * GET /api/files/:id
 *
 * GridFS files are streamed directly from MongoDB to the HTTP response.
 * S3-backed files (legacy) are downloaded to a buffer first then sent.
 * Both paths set the same response headers so the frontend is unaffected.
 */
export const downloadFile = asyncHandler(async (req, res) => {
  const file = await findAndAuthorizeFile(req.params.id, req.user);

  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
  res.setHeader('Content-Disposition', contentDisposition(file));

  if (file.gridfsId) {
    // Stream directly from GridFS — no in-memory buffering.
    res.setHeader('Content-Length', file.size);

    const stream = getGridFSDownloadStream(file.gridfsId);

    stream.on('error', (err) => {
      const msg = String(err?.message || '');
      const notFound =
        msg.includes('FileNotFound') ||
        err?.code === 'ENOENT' ||
        msg.toLowerCase().includes('not found');

      if (!res.headersSent) {
        res
          .status(notFound ? HTTP_STATUS.NOT_FOUND : HTTP_STATUS.INTERNAL_SERVER_ERROR)
          .json({
            success: false,
            message: notFound ? 'File not found' : 'File download failed',
          });
      }
    });

    stream.pipe(res);
    return;
  }

  // Legacy S3 path — buffer and send.
  const { buffer } = await loadAuthorizedFile(req.params.id, req.user);
  res.setHeader('Content-Length', buffer.length);
  res.status(HTTP_STATUS.OK).send(buffer);
});

/**
 * DELETE /api/files/:id
 *
 * Removes the GridFS file and the StoredFile document.
 * Only the file owner may delete. Returns 200 on success.
 */
export const deleteFile = asyncHandler(async (req, res) => {
  await deleteStoredFile(req.params.id, req.user);
  res.status(HTTP_STATUS.OK).json({ success: true, message: 'File deleted' });
});
