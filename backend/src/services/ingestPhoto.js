import crypto from 'node:crypto';
import path from 'node:path';
import exifr from 'exifr';
import sharp from 'sharp';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo, PHOTO_SOURCES } from '../models/Photo.js';
import { UploadToken } from '../models/UploadToken.js';
import { getSignedPhotoUrls, uploadPhotoBuffer } from '../config/cloudinary.js';
import { enqueuePhotoProcessing } from '../queues/photoQueue.js';
import { broadcastEventAiProgress, emitPhotoUploaded } from '../config/socket.js';
import { assertPlanAllowsUpload } from './planLimits.js';
import { ApiError } from '../middleware/errorHandler.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB

export async function syncEventPhotoCounters(eventId) {
  const [agg] = await Photo.aggregate([
    { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
    {
      $group: {
        _id: null,
        totalPhotos: { $sum: 1 },
        aiProcessedCount: {
          $sum: { $cond: [{ $eq: ['$aiStatus', 'completed'] }, 1, 0] },
        },
        storageUsedBytes: { $sum: { $ifNull: ['$size', 0] } },
      },
    },
  ]);

  await Event.findByIdAndUpdate(eventId, {
    totalPhotos: agg?.totalPhotos || 0,
    aiProcessedCount: agg?.aiProcessedCount || 0,
    storageUsedBytes: agg?.storageUsedBytes || 0,
  });

  return agg || { totalPhotos: 0, aiProcessedCount: 0, storageUsedBytes: 0 };
}

function formatPhotoWithSignedUrls(photo) {
  const json = photo.toJSON();
  const signedUrls = getSignedPhotoUrls(photo);
  json.imageUrl = signedUrls.imageUrl;
  json.url = signedUrls.imageUrl;
  json.thumbnailUrl = signedUrls.thumbnailUrl;
  json.signedExpiresAt = signedUrls.expiresAt;
  return json;
}

/**
 * Shared multi-source photo ingestion pipeline used by:
 * - Web dashboard uploader (source: 'web')
 * - Mobile Camera PWA (source: 'mobile_camera')
 * - FTP & Desktop uploader (source: 'ftp' | 'desktop_uploader')
 *
 * Steps:
 * 1. Validate MIME type, extension & max size
 * 2. Extract EXIF capturedAt (non-fatal)
 * 3. Rotate by EXIF orientation & strip unsafe metadata (GPS, maker notes, etc.)
 * 4. Compute SHA-256 fileHash & skip duplicates within the same event
 * 5. Enforce Phase 14 plan photo/storage limits
 * 6. Upload sanitized buffer to Cloudinary (with thumbnail) or local dev storage
 * 7. Create Photo document & update Event + UploadToken counters
 * 8. Enqueue BullMQ "photo-processing" AI job
 * 9. Emit Socket.IO `photo:uploaded` & `ai:progress`
 */
export async function ingestPhoto(file, eventId, source = 'web', uploaderInfo = {}) {
  if (!file || !file.buffer) {
    throw new ApiError(400, 'No image file provided.');
  }

  const normalizedSource = PHOTO_SOURCES.includes(source) ? source : 'web';
  const originalFilename = String(file.originalname || 'photo.jpg').slice(0, 200);
  const ext = path.extname(originalFilename).toLowerCase();

  if (!ALLOWED_MIME_TYPES.has(file.mimetype) || (ext && !ALLOWED_EXTENSIONS.has(ext))) {
    throw new ApiError(400, 'Only JPG, PNG, and WebP images are supported.');
  }

  if (file.size > MAX_UPLOAD_BYTES || file.buffer.length > MAX_UPLOAD_BYTES) {
    throw new ApiError(400, 'Image exceeds maximum allowed size (15 MB).');
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new ApiError(404, 'Event not found.');
  }

  // Extract EXIF capture timestamp safely before stripping metadata
  let capturedAt = null;
  try {
    const exif = await exifr.parse(file.buffer, ['DateTimeOriginal', 'CreateDate']);
    const rawDate = exif?.DateTimeOriginal || exif?.CreateDate;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      capturedAt = rawDate;
    }
  } catch {
    // Non-fatal: many WebP/PNG or compressed uploads lack EXIF
  }

  // Compute SHA-256 hash on original raw bytes for reliable duplicate detection
  // (even across retries with different compression metadata)
  const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');

  // Skip duplicate if same (eventId, fileHash) already exists
  const existing = await Photo.findOne({ eventId: event._id, fileHash });
  if (existing) {
    return {
      skipped: true,
      duplicate: true,
      message: 'Duplicate photo skipped (already exists in this event).',
      photo: formatPhotoWithSignedUrls(existing),
    };
  }

  // Enforce SaaS plan limits (photos & storage) across EVERY ingest path
  await assertPlanAllowsUpload(event.photographerId, file.buffer.length);

  // Auto-rotate by EXIF orientation & strip unsafe metadata (GPS, camera serials, etc.)
  let cleanBuffer = file.buffer;
  let cleanMime = file.mimetype;
  try {
    const pipeline = sharp(file.buffer, { failOn: 'none' }).rotate();
    if (file.mimetype === 'image/png') {
      cleanBuffer = await pipeline.png({ compressionLevel: 8 }).toBuffer();
      cleanMime = 'image/png';
    } else if (file.mimetype === 'image/webp') {
      cleanBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
      cleanMime = 'image/webp';
    } else {
      // Standard libjpeg-turbo encoding (much faster & lower RAM on cloud free tiers than mozjpeg)
      cleanBuffer = await pipeline.jpeg({ quality: 88 }).toBuffer();
      cleanMime = 'image/jpeg';
    }
  } catch (err) {
    console.warn('[INGEST] sharp sanitization fallback:', err.message);
  }

  // Upload to Cloudinary (with eager thumbnail) or local dev fallback
  const stored = await uploadPhotoBuffer(cleanBuffer, {
    eventId: event._id.toString(),
    mimetype: cleanMime,
    originalName: originalFilename,
  });

  // Respect event Live Mode: publish immediately when ON, hold in review queue when OFF
  const isLiveMode = event.settings?.liveMode !== false;
  const reviewStatus = isLiveMode ? 'approved' : 'pending_review';
  const uploadedAt = new Date();
  const rawDelay = capturedAt ? uploadedAt.getTime() - capturedAt.getTime() : 0;
  const ingestDelayMs = rawDelay > 0 && rawDelay < 24 * 60 * 60 * 1000 ? rawDelay : 0;

  // Create Photo doc (handle race condition on unique compound index cleanly)
  let photo;
  try {
    photo = await Photo.create({
      eventId: event._id,
      photographerId: event.photographerId,
      source: normalizedSource,
      uploaderId: uploaderInfo.uploaderId || null,
      uploaderLabel: String(uploaderInfo.uploaderLabel || 'Studio Web').slice(0, 120),
      fileHash,
      capturedAt,
      originalFilename,
      originalName: originalFilename,
      imageUrl: stored.imageUrl,
      thumbnailUrl: stored.thumbnailUrl,
      publicId: stored.publicId,
      uploadStatus: 'completed',
      aiStatus: 'pending',
      reviewStatus,
      ingestDelayMs,
      totalFaces: 0,
      size: stored.size || cleanBuffer.length,
      uploadedAt,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const raceExisting = await Photo.findOne({ eventId: event._id, fileHash });
      if (raceExisting) {
        return {
          skipped: true,
          duplicate: true,
          message: 'Duplicate photo skipped.',
          photo: formatPhotoWithSignedUrls(raceExisting),
        };
      }
    }
    throw err;
  }

  // Update token usage stats when uploaded via UploadToken
  if (uploaderInfo.uploadTokenId) {
    await UploadToken.updateOne(
      { _id: uploaderInfo.uploadTokenId },
      { $inc: { uploadCount: 1 }, $set: { lastUsedAt: new Date() } }
    ).catch(() => {});
  }

  // Sync event counters
  const eventStats = await syncEventPhotoCounters(event._id);

  // Enqueue BullMQ AI job
  const queueJob = await enqueuePhotoProcessing({
    photoId: photo._id.toString(),
    eventId: event._id.toString(),
    photographerId: event.photographerId.toString(),
    publicId: photo.publicId,
    imageUrl: photo.imageUrl,
  });

  const formatted = {
    ...formatPhotoWithSignedUrls(photo),
    queueJob,
  };

  // Emit real-time Socket.IO events (never broadcast photo URLs to guests in Private "Only You" albums)
  const isPrivateOnlyYou = event.settings?.privateOnlyYou !== false;
  emitPhotoUploaded(
    event._id,
    {
      eventId: event._id.toString(),
      photo: formatted,
      originalName: originalFilename,
      source: normalizedSource,
      uploaderLabel: photo.uploaderLabel,
      reviewStatus,
      uploadedAt: photo.uploadedAt,
    },
    { broadcastGuest: reviewStatus === 'approved' && !isPrivateOnlyYou }
  );
  broadcastEventAiProgress(event._id);

  return {
    skipped: false,
    duplicate: false,
    photo: formatted,
    eventStats,
  };
}
