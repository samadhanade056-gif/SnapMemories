import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import { ApiError } from './errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const COVERS_DIR = path.resolve(__dirname, '../../uploads/covers');

if (!fs.existsSync(COVERS_DIR)) {
  fs.mkdirSync(COVERS_DIR, { recursive: true });
}

const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const allowedExtensions = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function imageFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!allowedMimeTypes.has(file.mimetype) || (ext && !allowedExtensions.has(ext))) {
    return cb(new ApiError(400, 'Only JPG, PNG, and WebP images are allowed.'));
  }
  return cb(null, true);
}

// Disk storage for single event cover uploads
const coverStorage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, COVERS_DIR);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    const safeExt = allowedExtensions.has(ext) ? ext : '.jpg';
    cb(null, `cover-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`);
  },
});

export const coverUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max cover image
  },
});

export { coverStorage };

// Memory storage for multi-file photo uploads streamed to Cloudinary
export const photoMemoryUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB per wedding photo
    files: 30, // up to 30 files per multipart request
  },
});
