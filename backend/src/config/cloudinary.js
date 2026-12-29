import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const LOCAL_PHOTOS_DIR = path.resolve(__dirname, '../../uploads/photos');

function parseCloudinaryUrl(rawUrl = '') {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('cloudinary://')) return {};
  try {
    const parsed = new URL(trimmed);
    const urlKey = decodeURIComponent(parsed.username || '').trim();
    const urlSecret = decodeURIComponent(parsed.password || '').trim();
    const urlCloud = decodeURIComponent(parsed.hostname || '').trim();
    const isPlaceholder = (v) => !v || /^<.*>$/.test(v);
    return {
      cloudName: isPlaceholder(urlCloud) ? '' : urlCloud,
      apiKey: isPlaceholder(urlKey) ? '' : urlKey,
      apiSecret: isPlaceholder(urlSecret) ? '' : urlSecret,
    };
  } catch {
    return {};
  }
}

const stripQuotes = (v = '') => v.trim().replace(/^["']|["']$/g, '');
const urlConfig = parseCloudinaryUrl(stripQuotes(process.env.CLOUDINARY_URL || ''));
const cloudName = stripQuotes(process.env.CLOUDINARY_CLOUD_NAME || urlConfig.cloudName || '');
const apiKey = stripQuotes(process.env.CLOUDINARY_API_KEY || urlConfig.apiKey || '');
const apiSecret = stripQuotes(process.env.CLOUDINARY_API_SECRET || urlConfig.apiSecret || '');
const deliveryType =
  (process.env.CLOUDINARY_DELIVERY_TYPE || 'authenticated').trim() === 'upload'
    ? 'upload'
    : 'authenticated';
const requireDirectCloudinary = process.env.CLOUDINARY_REQUIRE_DIRECT === 'true';

const configured = Boolean(cloudName && apiKey && apiSecret);

if (configured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

export function isCloudinaryConfigured() {
  return configured;
}

export function getCloudinaryStatus() {
  return {
    configured,
    cloudName: cloudName || null,
    deliveryType,
    requireDirect: requireDirectCloudinary,
    missing: [
      !cloudName && 'CLOUDINARY_CLOUD_NAME',
      !apiKey && 'CLOUDINARY_API_KEY',
      !apiSecret && 'CLOUDINARY_API_SECRET',
    ].filter(Boolean),
  };
}

/**
 * Uploads an image buffer directly to Cloudinary with generated thumbnail transformation.
 * Falls back cleanly to local disk storage during local development when
 * Cloudinary env variables are not yet populated (unless CLOUDINARY_REQUIRE_DIRECT=true).
 */
export async function uploadPhotoBuffer(buffer, { eventId, mimetype, originalName }) {
  if (configured) {
    return new Promise((resolve, reject) => {
      const uploadOptions = {
        folder: `snapmemories/events/${eventId}`,
        resource_type: 'image',
        type: deliveryType,
        quality: 'auto:good',
        fetch_format: 'auto',
        eager: [
          { width: 640, crop: 'limit', quality: 'auto', fetch_format: 'auto' },
        ],
        eager_async: false,
      };

      const uploadStream = cloudinary.uploader.upload_stream(
        uploadOptions,
        (error, result) => {
          if (error) {
            const msg = String(error.message || 'Cloudinary upload failed');
            if (/invalid signature/i.test(msg)) {
              const wrapped = new Error(
                'Cloudinary rejected the upload signature — verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.'
              );
              wrapped.statusCode = 502;
              wrapped.isOperational = true;
              return reject(wrapped);
            }
            error.statusCode = error.statusCode || error.http_code || 502;
            return reject(error);
          }

          const thumbnailUrl =
            result.eager?.[0]?.secure_url ||
            cloudinary.url(result.public_id, {
              type: deliveryType,
              sign_url: deliveryType === 'authenticated',
              secure: true,
              width: 640,
              crop: 'limit',
              quality: 'auto',
              fetch_format: 'auto',
            });

          return resolve({
            imageUrl: result.secure_url,
            thumbnailUrl,
            publicId: result.public_id,
            size: result.bytes,
            storage: 'cloudinary',
          });
        }
      );

      uploadStream.end(buffer);
    });
  }

  if (requireDirectCloudinary) {
    const missing = getCloudinaryStatus().missing.join(', ');
    throw new Error(
      `Direct Cloudinary upload is required, but missing env vars: ${missing}`
    );
  }

  // Local development fallback (keeps upload flow testable before Cloudinary keys are added)
  const eventDir = path.join(LOCAL_PHOTOS_DIR, String(eventId));
  if (!fs.existsSync(eventDir)) {
    fs.mkdirSync(eventDir, { recursive: true });
  }

  const extMap = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
  };
  const ext = extMap[mimetype] || path.extname(originalName || '').toLowerCase() || '.jpg';
  const filename = `photo-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  const filePath = path.join(eventDir, filename);

  await fs.promises.writeFile(filePath, buffer);

  const relativeUrl = `/uploads/photos/${eventId}/${filename}`;
  return {
    imageUrl: relativeUrl,
    thumbnailUrl: relativeUrl,
    publicId: `local:${eventId}/${filename}`,
    size: buffer.length,
    storage: 'local',
  };
}

/**
 * Uploads an event cover image directly to Cloudinary when configured.
 */
export async function uploadCoverBuffer(buffer, { originalName = 'cover.jpg' } = {}) {
  if (!configured) {
    if (requireDirectCloudinary) {
      const missing = getCloudinaryStatus().missing.join(', ');
      throw new Error(
        `Direct Cloudinary upload is required, but missing env vars: ${missing}`
      );
    }
    return null;
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: 'snapmemories/covers',
        resource_type: 'image',
        type: 'upload',
        quality: 'auto:good',
        fetch_format: 'auto',
        transformation: [{ width: 1920, crop: 'limit' }],
      },
      (error, result) => {
        if (error) {
          const msg = String(error.message || 'Cloudinary cover upload failed');
          if (/invalid signature/i.test(msg)) {
            const wrapped = new Error(
              'Cloudinary rejected the upload signature — verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.'
            );
            wrapped.statusCode = 502;
            wrapped.isOperational = true;
            return reject(wrapped);
          }
          error.statusCode = error.statusCode || error.http_code || 502;
          return reject(error);
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          filename: originalName,
          size: result.bytes,
          storage: 'cloudinary',
        });
      }
    );

    uploadStream.end(buffer);
  });
}

/**
 * Deletes an uploaded asset from Cloudinary or local fallback storage.
 */
export async function deleteStoredAsset(publicId) {
  if (!publicId) return;

  if (publicId.startsWith('local:')) {
    const relative = publicId.replace(/^local:/, '');
    const fullPath = path.join(LOCAL_PHOTOS_DIR, relative);
    if (fullPath.startsWith(LOCAL_PHOTOS_DIR) && fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath).catch(() => {});
    }
    return;
  }

  if (configured) {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      type: deliveryType,
      invalidate: true,
    });
  }
}

/**
 * Generates a time-limited HMAC signature for local private photo URLs.
 */
export function signLocalPhotoAccess(photoId, expiresAtUnix) {
  return crypto
    .createHmac('sha256', env.jwtSecret || 'dev-signing-secret')
    .update(`${photoId}:${expiresAtUnix}`)
    .digest('hex');
}

export function verifyLocalPhotoSignature(photoId, expiresAtUnix, signature) {
  if (!expiresAtUnix || !signature) return false;
  if (Math.floor(Date.now() / 1000) > Number(expiresAtUnix)) return false;

  const expected = signLocalPhotoAccess(photoId, expiresAtUnix);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

/**
 * Returns a signed, expiring URL for private galleries.
 */
export function getSignedPhotoUrls(photo, ttlSeconds = 3600) {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;

  if (configured && photo.publicId && !photo.publicId.startsWith('local:')) {
    const signUrl = deliveryType === 'authenticated';
    const imageUrl = cloudinary.url(photo.publicId, {
      type: deliveryType,
      sign_url: signUrl,
      secure: true,
      ...(signUrl ? { expires_at: expiresAt } : {}),
      quality: 'auto:good',
      fetch_format: 'auto',
    });

    const thumbnailUrl = cloudinary.url(photo.publicId, {
      type: deliveryType,
      sign_url: signUrl,
      secure: true,
      ...(signUrl ? { expires_at: expiresAt } : {}),
      width: 640,
      crop: 'limit',
      quality: 'auto',
      fetch_format: 'auto',
    });

    return { imageUrl, thumbnailUrl, expiresAt };
  }

  const sig = signLocalPhotoAccess(String(photo.id || photo._id), expiresAt);
  const signedPath = `/api/photos/signed/${photo.id || photo._id}?exp=${expiresAt}&sig=${sig}`;
  return {
    imageUrl: signedPath,
    thumbnailUrl: signedPath,
    expiresAt,
  };
}
