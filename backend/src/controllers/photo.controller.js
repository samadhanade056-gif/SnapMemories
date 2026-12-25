import path from 'node:path';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { Face } from '../models/Face.js';
import {
  LOCAL_PHOTOS_DIR,
  deleteStoredAsset,
  getSignedPhotoUrls,
  verifyLocalPhotoSignature,
} from '../config/cloudinary.js';
import { deleteVectorsByPhotoIds } from '../config/qdrant.js';
import { ingestPhoto, syncEventPhotoCounters } from '../services/ingestPhoto.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

function assertObjectId(id, label = 'ID') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, `Invalid ${label}.`);
  }
}

function assertEventOwnership(event, user) {
  if (!event) throw new ApiError(404, 'Event not found.');
  const isOwner = event.photographerId.toString() === user._id.toString();
  if (!isOwner && user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to modify this event.');
  }
}

function formatPhotoResponse(photo, { signed = true } = {}) {
  const json = photo.toJSON();
  if (signed) {
    const signedUrls = getSignedPhotoUrls(photo);
    json.imageUrl = signedUrls.imageUrl;
    json.url = signedUrls.imageUrl;
    json.thumbnailUrl = signedUrls.thumbnailUrl;
    json.signedExpiresAt = signedUrls.expiresAt;
  }
  return json;
}

/**
 * @route   POST /api/photos/upload
 * @desc    Upload single/multiple photos via shared ingestPhoto() service.
 *          Accepts either photographer JWT cookie OR X-Upload-Token header.
 * @access  Private (authenticateUploader)
 */
export const uploadPhotos = asyncHandler(async (req, res) => {
  const ctx = req.uploaderContext;
  const requestedEventId = req.body?.eventId || ctx.scopedEventId;
  assertObjectId(requestedEventId, 'event ID');

  // If authenticated via UploadToken, strictly lock uploads to its single event!
  if (ctx.type === 'token' && String(requestedEventId) !== String(ctx.scopedEventId)) {
    throw new ApiError(403, 'This upload token is restricted to a different event.');
  }

  if (ctx.type === 'jwt') {
    const event = await Event.findById(requestedEventId);
    assertEventOwnership(event, req.user);
  }

  const files = Array.isArray(req.files) ? req.files : req.file ? [req.file] : [];
  if (files.length === 0) {
    throw new ApiError(400, 'Please attach at least one JPG, PNG, or WebP image.');
  }

  const source = req.body?.source || ctx.source || 'web';
  const uploaderLabel =
    typeof req.body?.uploaderLabel === 'string' && req.body.uploaderLabel.trim()
      ? req.body.uploaderLabel.trim()
      : ctx.uploaderLabel;

  const uploaded = [];
  const duplicates = [];
  const failed = [];
  let lastEventStats = null;

  for (const file of files) {
    try {
      const result = await ingestPhoto(file, requestedEventId, source, {
        uploaderId: ctx.uploaderId,
        uploaderLabel,
        uploadTokenId: ctx.uploadTokenId,
      });

      if (result.duplicate) {
        duplicates.push({
          fileName: file.originalname,
          photo: result.photo,
          message: result.message,
        });
      } else {
        uploaded.push(result.photo);
        lastEventStats = result.eventStats;
      }
    } catch (err) {
      failed.push({
        fileName: file.originalname,
        error: err.message || 'Upload failed',
        statusCode: err.statusCode || 500,
      });
    }
  }

  if (uploaded.length === 0 && duplicates.length === 0 && failed.length > 0) {
    throw new ApiError(failed[0].statusCode || 500, failed[0].error, failed);
  }

  return res.status(201).json({
    success: true,
    message:
      uploaded.length > 0
        ? `Uploaded ${uploaded.length} photo${uploaded.length === 1 ? '' : 's'}${
            duplicates.length > 0 ? ` (${duplicates.length} duplicate skipped)` : ''
          }.`
        : `${duplicates.length} duplicate photo${duplicates.length === 1 ? '' : 's'} skipped.`,
    uploaded,
    duplicates,
    failed,
    eventStats: lastEventStats,
  });
});

/**
 * @route   GET /api/photos/:eventId
 * @desc    Paginated event photos with signed/private URLs
 * @access  Private (photographer | admin)
 */
export const getEventPhotos = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const useSigned = req.query.signed !== 'false';
  const skip = (page - 1) * limit;

  const [photos, total] = await Promise.all([
    Photo.find({ eventId: event._id })
      .sort({ uploadedAt: -1 })
      .skip(skip)
      .limit(limit),
    Photo.countDocuments({ eventId: event._id }),
  ]);

  return res.status(200).json({
    success: true,
    photos: photos.map((p) => formatPhotoResponse(p, { signed: useSigned })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      hasNextPage: page * limit < total,
      hasPrevPage: page > 1,
    },
  });
});

/**
 * @route   GET /api/photos/signed/:photoId?exp=&sig=
 * @desc    Serve a local photo only when HMAC signature & expiry are valid
 * @access  Signed URL
 */
export const serveSignedPhoto = asyncHandler(async (req, res) => {
  const { photoId } = req.params;
  const { exp, sig } = req.query;

  assertObjectId(photoId, 'photo ID');

  if (!verifyLocalPhotoSignature(photoId, exp, sig)) {
    throw new ApiError(403, 'Signed photo URL is invalid or expired.');
  }

  const photo = await Photo.findById(photoId);
  if (!photo) throw new ApiError(404, 'Photo not found.');

  if (photo.publicId?.startsWith('local:')) {
    const relative = photo.publicId.replace(/^local:/, '');
    const filePath = path.join(LOCAL_PHOTOS_DIR, relative);
    if (!filePath.startsWith(LOCAL_PHOTOS_DIR)) {
      throw new ApiError(403, 'Forbidden path.');
    }
    return res.sendFile(filePath);
  }

  return res.redirect(photo.imageUrl);
});

/**
 * @route   DELETE /api/photos/:photoId
 * @desc    Delete a single photo (ownership check + asset & vector cleanup + counter sync)
 * @access  Private (photographer | admin)
 */
export const deletePhoto = asyncHandler(async (req, res) => {
  const { photoId } = req.params;
  assertObjectId(photoId, 'photo ID');

  const photo = await Photo.findById(photoId);
  if (!photo) throw new ApiError(404, 'Photo not found.');

  const isOwner = photo.photographerId.toString() === req.user._id.toString();
  if (!isOwner && req.user.role !== 'admin') {
    throw new ApiError(403, 'You do not have permission to delete this photo.');
  }

  await Promise.allSettled([
    deleteStoredAsset(photo.publicId),
    deleteVectorsByPhotoIds([photo._id.toString()]),
    Face.deleteMany({ photoId: photo._id }),
  ]);
  await Photo.deleteOne({ _id: photo._id });
  const eventStats = await syncEventPhotoCounters(photo.eventId);

  return res.status(200).json({
    success: true,
    message: 'Photo deleted.',
    deletedId: photo._id,
    eventStats,
  });
});

/**
 * @route   POST /api/photos/bulk-delete
 * @desc    Delete multiple photos belonging to the authenticated photographer
 * @access  Private (photographer | admin)
 */
export const bulkDeletePhotos = asyncHandler(async (req, res) => {
  const { photoIds } = req.body;
  if (!Array.isArray(photoIds) || photoIds.length === 0) {
    throw new ApiError(400, 'Please provide at least one photo ID to delete.');
  }

  const validIds = photoIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (validIds.length === 0) {
    throw new ApiError(400, 'No valid photo IDs provided.');
  }

  const ownershipFilter =
    req.user.role === 'admin'
      ? { _id: { $in: validIds } }
      : { _id: { $in: validIds }, photographerId: req.user._id };

  const photos = await Photo.find(ownershipFilter);
  if (photos.length === 0) {
    throw new ApiError(404, 'No matching photos found.');
  }

  const affectedEventIds = [...new Set(photos.map((p) => p.eventId.toString()))];
  const deletedIdStrings = photos.map((p) => p._id.toString());

  await Promise.allSettled([
    ...photos.map((p) => deleteStoredAsset(p.publicId)),
    deleteVectorsByPhotoIds(deletedIdStrings),
    Face.deleteMany({ photoId: { $in: photos.map((p) => p._id) } }),
  ]);
  await Photo.deleteMany({ _id: { $in: photos.map((p) => p._id) } });
  await Promise.all(affectedEventIds.map((eventId) => syncEventPhotoCounters(eventId)));

  return res.status(200).json({
    success: true,
    message: `Deleted ${photos.length} photo${photos.length === 1 ? '' : 's'}.`,
    deletedCount: photos.length,
    deletedIds: photos.map((p) => p._id),
  });
});
