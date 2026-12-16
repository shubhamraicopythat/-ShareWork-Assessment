import { HTTP_STATUS } from '../constants/httpStatus.js';
import { AppError } from './AppError.js';

/**
 * Detects the MIME type of a buffer by reading its magic bytes.
 * Returns null when the signature is not recognised.
 *
 * Supported signatures:
 *   JPEG      FF D8 FF
 *   PNG       89 50 4E 47 0D 0A 1A 0A
 *   GIF       47 49 46 38 (GIF8...)
 *   WebP      52 49 46 46 ?? ?? ?? ?? 57 45 42 50
 *   BMP       42 4D
 *   TIFF/LE   49 49 2A 00
 *   TIFF/BE   4D 4D 00 2A
 *   PDF       25 50 44 46  (%PDF)
 *   ZIP       50 4B 03 04  (PK..)
 *   ZIP-empty 50 4B 05 06
 *   ZIP-span  50 4B 07 08
 */
const detectMimeFromBuffer = (buf) => {
  if (!buf || buf.length < 4) return null;

  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';

  // PNG
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) return 'image/png';

  // GIF (GIF87a / GIF89a)
  if (
    buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38
  ) return 'image/gif';

  // WebP  (RIFF at 0-3, WEBP at 8-11)
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return 'image/webp';

  // BMP
  if (buf[0] === 0x42 && buf[1] === 0x4d) return 'image/bmp';

  // TIFF little-endian
  if (
    buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00
  ) return 'image/tiff';

  // TIFF big-endian
  if (
    buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a
  ) return 'image/tiff';

  // PDF (%PDF)
  if (
    buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46
  ) return 'application/pdf';

  // ZIP (PK magic: 03 04 / 05 06 / 07 08)
  if (
    buf[0] === 0x50 && buf[1] === 0x4b &&
    (buf[2] === 0x03 || buf[2] === 0x05 || buf[2] === 0x07)
  ) return 'application/zip';

  return null;
};

/**
 * Returns the content-category of a MIME string: 'image' | 'pdf' | 'zip' | null.
 */
const mimeCategory = (mime) => {
  if (!mime) return null;
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.includes('zip')) return 'zip';
  return null;
};

/**
 * Validates `buf` by reading magic bytes.
 *
 * Throws AppError (400) when:
 *   - the buffer is empty
 *   - the magic bytes don't match any allowed type
 *   - the detected content category differs from the declared MIME category
 *     (e.g. a JPEG labelled as application/pdf)
 *
 * @param {Buffer} buf             - File buffer from multer memory storage.
 * @param {string} declaredMime    - MIME type reported by the client / multer.
 * @returns {string}               - The detected canonical MIME type.
 */
export const validateFileContent = (buf, declaredMime) => {
  if (!buf || buf.length === 0) {
    throw new AppError('Empty file', HTTP_STATUS.BAD_REQUEST);
  }

  const detected = detectMimeFromBuffer(buf);
  if (!detected) {
    throw new AppError('Invalid file type', HTTP_STATUS.BAD_REQUEST);
  }

  const detectedCat = mimeCategory(detected);
  const declaredCat = mimeCategory(declaredMime);

  // If we recognise both categories they must agree.
  if (declaredCat && detectedCat && detectedCat !== declaredCat) {
    throw new AppError('File content does not match declared type', HTTP_STATUS.BAD_REQUEST);
  }

  return detected;
};
