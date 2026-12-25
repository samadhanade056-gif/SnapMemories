import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { UploadToken } from '../models/UploadToken.js';
import { FtpCredential } from '../models/FtpCredential.js';
import { getSignedPhotoUrls } from '../config/cloudinary.js';
import { emitPhotoApproved } from '../config/socket.js';
import { enqueuePhotoProcessing, isQueueReady } from '../queues/photoQueue.js';
import { processPhotoJob } from '../../jobs/photoProcessor.js';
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
    throw new ApiError(403, 'You do not have permission to access this event.');
  }
}

function resolveConnectionStatus({ revoked, expiresAt, lastActivityAt }) {
  if (revoked) return 'revoked';
  if (expiresAt && new Date(expiresAt).getTime() < Date.now()) return 'expired';
  if (lastActivityAt && Date.now() - new Date(lastActivityAt).getTime() <= 5 * 60 * 1000) {
    return 'online';
  }
  return 'idle';
}

function formatPhoto(photo) {
  const json = photo.toJSON();
  const signed = getSignedPhotoUrls(photo);
  return {
    ...json,
    imageUrl: signed.imageUrl,
    thumbnailUrl: signed.thumbnailUrl,
  };
}

/**
 * @route   GET /api/live-camera/:eventId
 * @desc    Unified command-center payload for Phone Camera, FTP, and Desktop Uploader
 * @access  Private (photographer | admin)
 */
export const getLiveCameraSnapshot = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

  const [tokens, ftpCreds, livePhotos, reviewQueue, failedUploads, hourlyAgg, delayAgg] =
    await Promise.all([
      UploadToken.find({ eventId: event._id }).sort({ createdAt: -1 }),
      FtpCredential.find({ eventId: event._id }).sort({ createdAt: -1 }),
      Photo.find({ eventId: event._id }).sort({ uploadedAt: -1 }).limit(36),
      Photo.find({ eventId: event._id, reviewStatus: 'pending_review' })
        .sort({ uploadedAt: -1 })
        .limit(40),
      Photo.find({
        eventId: event._id,
        $or: [{ uploadStatus: 'failed' }, { aiStatus: 'failed' }],
      })
        .sort({ uploadedAt: -1 })
        .limit(24),
      Photo.aggregate([
        { $match: { eventId: event._id, uploadedAt: { $gte: twelveHoursAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d %H:00', date: '$uploadedAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Photo.aggregate([
        { $match: { eventId: event._id, ingestDelayMs: { $gt: 0 } } },
        { $group: { _id: null, avgDelayMs: { $avg: '$ingestDelayMs' } } },
      ]),
    ]);

  // Build unified connections list across all 3 ingest channels
  const phoneConnections = tokens
    .filter((t) => t.type === 'mobile')
    .map((t) => ({
      id: t._id.toString(),
      channel: 'mobile',
      label: t.label,
      type: 'Phone Camera',
      status: resolveConnectionStatus({
        revoked: t.revoked,
        expiresAt: t.expiresAt,
        lastActivityAt: t.lastUsedAt,
      }),
      lastUploadTime: t.lastUsedAt,
      photosUploaded: t.uploadCount || 0,
      expiresAt: t.expiresAt,
    }));

  const desktopConnections = tokens
    .filter((t) => t.type === 'desktop')
    .map((t) => ({
      id: t._id.toString(),
      channel: 'desktop',
      label: t.label,
      type: 'Desktop Uploader',
      status: resolveConnectionStatus({
        revoked: t.revoked,
        expiresAt: t.expiresAt,
        lastActivityAt: t.lastUsedAt,
      }),
      lastUploadTime: t.lastUsedAt,
      photosUploaded: t.uploadCount || 0,
      expiresAt: t.expiresAt,
    }));

  const ftpConnections = ftpCreds.map((c) => ({
    id: c._id.toString(),
    channel: 'ftp',
    label: c.label,
    type: 'FTP Camera',
    username: c.username,
    status: resolveConnectionStatus({
      revoked: c.revoked,
      expiresAt: c.expiresAt,
      lastActivityAt: c.lastFileReceivedAt || c.lastLoginAt,
    }),
    lastUploadTime: c.lastFileReceivedAt || c.lastLoginAt,
    photosUploaded: c.uploadCount || 0,
    expiresAt: c.expiresAt,
  }));

  // Build zero-filled 12-hour Photos per Hour chart series
  const hourlyMap = new Map(hourlyAgg.map((r) => [r._id, r.count]));
  const photosPerHour = [];
  const now = new Date();
  now.setMinutes(0, 0, 0);
  for (let i = 11; i >= 0; i -= 1) {
    const slot = new Date(now.getTime() - i * 60 * 60 * 1000);
    const key = slot.toISOString().slice(0, 13).replace('T', ' ') + ':00';
    const label = slot.toLocaleTimeString('en-US', { hour: 'numeric' });
    photosPerHour.push({ hour: label, photos: hourlyMap.get(key) || 0 });
  }

  const avgDelaySec = delayAgg[0]?.avgDelayMs
    ? Number((delayAgg[0].avgDelayMs / 1000).toFixed(1))
    : 0;

  return res.status(200).json({
    success: true,
    event: {
      id: event._id,
      eventName: event.eventName,
      liveMode: event.settings?.liveMode !== false,
      status: event.status,
      totalPhotos: event.totalPhotos || 0,
    },
    connections: {
      mobile: phoneConnections,
      ftp: ftpConnections,
      desktop: desktopConnections,
    },
    liveFeed: livePhotos.map(formatPhoto),
    reviewQueue: reviewQueue.map(formatPhoto),
    failedUploads: failedUploads.map(formatPhoto),
    stats: {
      photosPerHour,
      avgDelaySec,
      pendingReviewCount: reviewQueue.length,
      failedCount: failedUploads.length,
      totalConnections:
        phoneConnections.length + ftpConnections.length + desktopConnections.length,
    },
  });
});

/**
 * @route   PATCH /api/live-camera/:eventId/live-mode
 * @desc    Toggle event Live Mode ON (auto-publish) or OFF (review queue first)
 * @access  Private (photographer | admin)
 */
export const toggleEventLiveMode = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const liveMode = Boolean(req.body?.liveMode);
  event.settings = {
    ...(event.settings?.toObject ? event.settings.toObject() : event.settings),
    liveMode,
  };
  await event.save();

  return res.status(200).json({
    success: true,
    liveMode,
    message: liveMode
      ? 'Live Mode ON — new photos publish directly to the guest gallery.'
      : 'Review Queue ON — new photos wait for your approval before guests see them.',
  });
});

/**
 * @route   PATCH /api/live-camera/:eventId/photos/:photoId/review
 * @desc    Approve or hide a photo from the Live Camera review queue
 * @access  Private (photographer | admin)
 */
export const reviewPhoto = asyncHandler(async (req, res) => {
  const { eventId, photoId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(photoId, 'photo ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const reviewStatus = req.body?.reviewStatus;
  if (!['approved', 'hidden'].includes(reviewStatus)) {
    throw new ApiError(400, 'reviewStatus must be either "approved" or "hidden".');
  }

  const photo = await Photo.findOne({ _id: photoId, eventId: event._id });
  if (!photo) throw new ApiError(404, 'Photo not found.');

  photo.reviewStatus = reviewStatus;
  await photo.save();

  const formatted = formatPhoto(photo);
  if (reviewStatus === 'approved') {
    emitPhotoApproved(event._id, {
      eventId: event._id.toString(),
      photoId: photo._id.toString(),
      photo: formatted,
      originalName: photo.originalFilename || photo.originalName,
    });
  }

  return res.status(200).json({
    success: true,
    message: reviewStatus === 'approved' ? 'Photo approved and published live!' : 'Photo hidden from guests.',
    photo: formatted,
  });
});

/**
 * @route   POST /api/live-camera/:eventId/retry/:photoId
 * @desc    Retry a failed AI processing job from the Live Camera dashboard
 * @access  Private (photographer | admin)
 */
export const retryLivePhoto = asyncHandler(async (req, res) => {
  const { eventId, photoId } = req.params;
  assertObjectId(eventId, 'event ID');
  assertObjectId(photoId, 'photo ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const photo = await Photo.findOne({ _id: photoId, eventId: event._id });
  if (!photo) throw new ApiError(404, 'Photo not found.');

  photo.aiStatus = 'pending';
  await photo.save();

  const payload = {
    photoId: photo._id.toString(),
    eventId: event._id.toString(),
    photographerId: photo.photographerId.toString(),
    publicId: photo.publicId,
    imageUrl: photo.imageUrl,
  };

  if (isQueueReady()) {
    await enqueuePhotoProcessing(payload);
  } else {
    setImmediate(() => processPhotoJob(payload).catch(() => {}));
  }

  return res.status(202).json({
    success: true,
    message: 'Photo requeued for AI face indexing.',
  });
});
