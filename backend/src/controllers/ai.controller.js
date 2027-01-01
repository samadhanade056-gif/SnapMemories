import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { FaceConsent, generateDeletionToken } from '../models/FaceConsent.js';
import {
  DEFAULT_SIMILARITY_THRESHOLD,
  ensureFacesCollection,
  getVectorStoreMode,
  isQdrantConfigured,
  searchFacesByEmbedding,
} from '../config/qdrant.js';
import { getSignedPhotoUrls } from '../config/cloudinary.js';
import { checkAiServiceHealth, detectAndEmbedBuffer } from '../services/aiClient.js';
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

/**
 * @route   POST /api/ai/process
 * @desc    Enqueue (or retry failed) AI face-detection & embedding jobs for an event
 * @access  Private (photographer | admin)
 */
export const processEventAi = asyncHandler(async (req, res) => {
  const {
    eventId,
    retryFailedOnly = false,
    force = false,
    photoIds,
    skipPreflight = false,
  } = req.body || {};
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  // Pre-flight check: ensure FastAPI AI service & Qdrant are reachable before requeuing
  if (!skipPreflight) {
    const [aiHealth, qdrantReady] = await Promise.all([
      checkAiServiceHealth(),
      ensureFacesCollection(),
    ]);

    const offline = [];
    if (!aiHealth.ready) {
      offline.push(
        aiHealth.url
          ? `FastAPI AI service (${aiHealth.url})`
          : 'FastAPI AI service (not configured in production)'
      );
    }
    if (!qdrantReady) {
      const qdrantLabel = isQdrantConfigured()
        ? process.env.QDRANT_URL
        : 'MongoDB vector fallback unavailable';
      offline.push(`Vector store (${qdrantLabel})`);
    }

    if (offline.length > 0) {
      throw new ApiError(
        503,
        `Cannot process photos yet — unreachable: ${offline.join(' and ')}. Start them and click Retry again.`
      );
    }
  }

  const filter = { eventId: event._id, uploadStatus: 'completed' };

  if (Array.isArray(photoIds) && photoIds.length > 0) {
    const validIds = photoIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
    filter._id = { $in: validIds };
  } else if (retryFailedOnly) {
    filter.aiStatus = 'failed';
  } else if (!force) {
    filter.aiStatus = { $in: ['pending', 'failed'] };
  }

  const photos = await Photo.find(filter).select('_id eventId photographerId publicId imageUrl');

  if (photos.length === 0) {
    return res.status(200).json({
      success: true,
      message: retryFailedOnly
        ? 'No failed photos to retry.'
        : 'All photos in this event are already processed.',
      queued: 0,
      mode: isQueueReady() ? 'bullmq' : 'direct',
    });
  }

  // Mark selected photos as pending before queuing
  await Photo.updateMany(
    { _id: { $in: photos.map((p) => p._id) } },
    { $set: { aiStatus: 'pending' } }
  );

  const queueReady = isQueueReady();
  let queuedCount = 0;

  if (queueReady) {
    for (const photo of photos) {
      await enqueuePhotoProcessing({
        photoId: photo._id.toString(),
        eventId: photo.eventId.toString(),
        photographerId: photo.photographerId.toString(),
        publicId: photo.publicId,
        imageUrl: photo.imageUrl,
      });
      queuedCount += 1;
    }
  } else {
    // When Redis isn't running locally, execute asynchronously in-process so dev testing still works
    queuedCount = photos.length;
    setImmediate(async () => {
      for (const photo of photos) {
        await processPhotoJob({
          photoId: photo._id.toString(),
          eventId: photo.eventId.toString(),
          photographerId: photo.photographerId.toString(),
          publicId: photo.publicId,
          imageUrl: photo.imageUrl,
        }).catch(() => {});
      }
    });
  }

  return res.status(202).json({
    success: true,
    message: `Queued ${queuedCount} photo${queuedCount === 1 ? '' : 's'} for AI face indexing.`,
    queued: queuedCount,
    eventId: event._id,
    mode: queueReady ? 'bullmq' : 'in-process',
  });
});

/**
 * @route   GET /api/ai/progress/:eventId
 * @desc    Event-wide AI processing counts, percentage, and failed photo list
 * @access  Private (photographer | admin)
 */
export const getEventAiProgress = asyncHandler(async (req, res) => {
  const { eventId } = req.params;
  assertObjectId(eventId, 'event ID');

  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  const [countsAgg, failedPhotos] = await Promise.all([
    Photo.aggregate([
      { $match: { eventId: event._id } },
      {
        $group: {
          _id: '$aiStatus',
          count: { $sum: 1 },
          faces: { $sum: { $ifNull: ['$totalFaces', 0] } },
        },
      },
    ]),
    Photo.find({ eventId: event._id, aiStatus: 'failed' })
      .sort({ uploadedAt: -1 })
      .limit(24)
      .select('originalName publicId imageUrl thumbnailUrl uploadedAt'),
  ]);

  const counts = {
    completed: 0,
    processing: 0,
    pending: 0,
    failed: 0,
  };
  let totalFaces = 0;

  for (const row of countsAgg) {
    if (row._id in counts) counts[row._id] = row.count;
    totalFaces += row.faces || 0;
  }

  const total = counts.completed + counts.processing + counts.pending + counts.failed;
  const percent = total > 0 ? Math.round((counts.completed / total) * 100) : 0;

  const formattedFailed = failedPhotos.map((p) => {
    const signed = getSignedPhotoUrls(p);
    return {
      id: p._id,
      originalName: p.originalName || 'Wedding photo',
      thumbnailUrl: signed.thumbnailUrl,
      uploadedAt: p.uploadedAt,
    };
  });

  return res.status(200).json({
    success: true,
    progress: {
      eventId: event._id,
      eventName: event.eventName,
      total,
      completed: counts.completed,
      processing: counts.processing,
      pending: counts.pending,
      failed: counts.failed,
      totalFaces,
      percent,
      queueConnected: isQueueReady(),
      failedPhotos: formattedFailed,
    },
  });
});

/**
 * @route   GET /api/ai/status
 * @desc    Check FastAPI AI service, Qdrant & BullMQ/Redis readiness
 * @access  Private (photographer | admin)
 */
export const getAiServiceHealth = asyncHandler(async (_req, res) => {
  const [aiHealth, qdrantReady] = await Promise.all([
    checkAiServiceHealth(),
    ensureFacesCollection(),
  ]);

  return res.status(200).json({
    success: true,
    services: {
      aiServiceReady: aiHealth.ready,
      aiService: aiHealth,
      qdrantReady,
      vectorStoreMode: getVectorStoreMode(),
      qdrantUrl: isQdrantConfigured() ? process.env.QDRANT_URL : 'mongodb-atlas-fallback',
      queueReady: isQueueReady(),
      allProcessingReady: aiHealth.ready && qdrantReady,
    },
  });
});

/**
 * @route   POST /api/ai/search
 * @desc    PUBLIC guest selfie search scoped strictly by QR token.
 *          - Requires explicit consent checkbox
 *          - Keeps selfie strictly in memory (never persisted unless explicitly opted in)
 *          - Rejects 0 or >1 faces with friendly messages
 *          - Stores minimal FaceConsent audit record + returns deletionToken
 * @access  Public (rate-limited, QR-token scoped)
 */
export const guestSelfieSearch = asyncHandler(async (req, res) => {
  const { qrToken, consentAccepted, guestName = '' } = req.body || {};

  if (consentAccepted !== 'true' && consentAccepted !== true) {
    throw new ApiError(
      400,
      'Please review and accept the face-search consent notice before continuing.'
    );
  }

  if (!qrToken || typeof qrToken !== 'string' || qrToken.trim().length < 6) {
    throw new ApiError(400, 'A valid event QR token is required.');
  }

  if (!req.file?.buffer) {
    throw new ApiError(400, 'Please capture or upload a selfie image.');
  }

  const event = await Event.findOne({ qrToken: qrToken.trim() });
  if (!event) {
    throw new ApiError(404, 'This wedding gallery could not be found.');
  }
  if (event.status === 'draft' || event.status === 'archived') {
    throw new ApiError(403, 'This wedding gallery is not currently open for search.');
  }
  if (event.settings?.expiryDate && new Date(event.settings.expiryDate).getTime() < Date.now()) {
    throw new ApiError(410, 'This gallery link has expired.');
  }
  if (event.settings?.faceSearchEnabled === false && event.settings?.privateOnlyYou === false) {
    throw new ApiError(403, 'AI selfie search is disabled for this wedding gallery.');
  }

  // Call FastAPI AI service using in-memory buffer (selfie is never written to disk)
  let aiResult;
  try {
    aiResult = await detectAndEmbedBuffer(req.file.buffer, {
      filename: req.file.originalname || 'selfie.jpg',
      mimetype: req.file.mimetype || 'image/jpeg',
    });
  } catch (err) {
    console.error('[SELFIE-SEARCH] AI service call failed:', err.message);
    throw new ApiError(
      503,
      'Our AI face scanner is temporarily unavailable. Please browse all photos or try again shortly.'
    );
  }

  const detectedFaces = Array.isArray(aiResult?.faces) ? aiResult.faces : [];

  if (detectedFaces.length === 0) {
    throw new ApiError(
      422,
      "We couldn't clearly see a face in that selfie. Try brighter lighting, remove sunglasses, and face the camera straight on."
    );
  }

  if (detectedFaces.length > 1) {
    throw new ApiError(
      422,
      `We spotted ${detectedFaces.length} faces in your photo. Please take a solo selfie so we only match photos of you.`
    );
  }

  const selfieEmbedding = detectedFaces[0].embedding;
  const threshold = Number(process.env.FACE_MATCH_THRESHOLD) || DEFAULT_SIMILARITY_THRESHOLD;

  let matches;
  try {
    matches = await searchFacesByEmbedding({
      eventId: event._id.toString(),
      embedding: selfieEmbedding,
      threshold,
      limit: 120,
    });
  } catch (err) {
    console.error('[SELFIE-SEARCH] Qdrant search failed:', err.message);
    throw new ApiError(
      503,
      'Our photo search index is temporarily unavailable. You can still browse all wedding photos!'
    );
  }

  const photoDocs = await Photo.find({
    _id: { $in: matches.map((m) => m.photoId) },
    eventId: event._id,
    uploadStatus: 'completed',
  });
  const photoMap = new Map(photoDocs.map((p) => [p._id.toString(), p]));
  const allowDownload = event.settings?.allowDownload ?? true;

  const results = matches
    .map((match) => {
      const photo = photoMap.get(match.photoId);
      if (!photo) return null;
      const matchPercent = Math.min(99, Math.max(0, Math.round(match.score * 100)));
      if (match.score < threshold || matchPercent < 75) return null;
      const signed = getSignedPhotoUrls(photo, 3600);
      return {
        id: photo._id,
        imageUrl: allowDownload ? signed.imageUrl : signed.thumbnailUrl,
        thumbnailUrl: signed.thumbnailUrl,
        originalName: photo.originalName || '',
        totalFaces: photo.totalFaces || 0,
        similarityScore: match.score,
        matchPercent,
        uploadedAt: photo.uploadedAt,
      };
    })
    .filter(Boolean);

  // Store consent record ONLY (no selfie image, no face embedding persisted!)
  const ipHash = req.ip
    ? crypto.createHash('sha256').update(req.ip).digest('hex').slice(0, 16)
    : '';

  const deletionToken = generateDeletionToken();
  const consentRecord = await FaceConsent.create({
    eventId: event._id,
    deletionToken,
    purpose: 'one_time_wedding_photo_search',
    guestName: typeof guestName === 'string' ? guestName.trim().slice(0, 100) : '',
    selfieStored: false,
    matchedCount: results.length,
    ipHash,
    consentedAt: new Date(),
  });

  return res.status(200).json({
    success: true,
    count: results.length,
    threshold,
    consentId: consentRecord._id,
    deletionToken,
    selfieStored: false,
    event: {
      id: event._id,
      eventName: event.eventName,
      allowDownload,
    },
    results,
  });
});

/**
 * @route   POST /api/ai/report-mismatch
 * @desc    Allow a guest to flag a false-positive ("not me") match
 * @access  Public (scoped by deletionToken)
 */
export const reportFaceMismatch = asyncHandler(async (req, res) => {
  const { deletionToken, photoId } = req.body || {};
  if (!deletionToken || !photoId || !mongoose.Types.ObjectId.isValid(photoId)) {
    throw new ApiError(400, 'Valid deletionToken and photoId are required.');
  }

  const consent = await FaceConsent.findOne({ deletionToken: String(deletionToken) });
  if (!consent) {
    throw new ApiError(404, 'Search session not found or already deleted.');
  }

  const alreadyReported = consent.notMeReports.some(
    (r) => r.photoId.toString() === String(photoId)
  );
  if (!alreadyReported) {
    consent.notMeReports.push({ photoId, reportedAt: new Date() });
    await consent.save();
  }

  return res.status(200).json({
    success: true,
    message: 'Thanks for letting us know — we hid this photo from your results.',
  });
});

/**
 * @route   DELETE /api/ai/face-data/:deletionToken
 * @desc    Delete guest consent record and any associated temporary selfie data
 * @access  Public (unguessable deletionToken)
 */
export const deleteGuestFaceData = asyncHandler(async (req, res) => {
  const { deletionToken } = req.params;
  if (!deletionToken || deletionToken.length < 8) {
    throw new ApiError(400, 'Invalid deletion token.');
  }

  const deleted = await FaceConsent.findOneAndDelete({ deletionToken });
  if (!deleted) {
    return res.status(200).json({
      success: true,
      message: 'Your face-search data has already been deleted.',
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Your consent record and all associated selfie search data have been deleted.',
  });
});

/**
 * @route   POST /api/ai/studio-search
 * @desc    Query Qdrant for matching photos inside an event using a 512-d selfie embedding (studio internal)
 * @access  Private (photographer | admin)
 */
export const searchByEmbedding = asyncHandler(async (req, res) => {
  const { eventId, embedding, threshold = DEFAULT_SIMILARITY_THRESHOLD, limit = 100 } =
    req.body || {};

  assertObjectId(eventId, 'event ID');
  const event = await Event.findById(eventId);
  assertEventOwnership(event, req.user);

  if (!Array.isArray(embedding) || embedding.length !== 512) {
    throw new ApiError(400, 'embedding must be a 512-dimensional float array.');
  }

  const matches = await searchFacesByEmbedding({
    eventId: event._id.toString(),
    embedding,
    threshold: Number(threshold),
    limit: Math.min(200, Math.max(1, Number(limit) || 100)),
  });

  const photoDocs = await Photo.find({
    _id: { $in: matches.map((m) => m.photoId) },
    eventId: event._id,
  });
  const photoMap = new Map(photoDocs.map((p) => [p._id.toString(), p]));

  const results = matches
    .map((match) => {
      const photo = photoMap.get(match.photoId);
      if (!photo) return null;
      const signed = getSignedPhotoUrls(photo);
      return {
        ...photo.toJSON(),
        imageUrl: signed.imageUrl,
        thumbnailUrl: signed.thumbnailUrl,
        similarityScore: match.score,
        matchedBbox: match.bbox,
      };
    })
    .filter(Boolean);

  return res.status(200).json({
    success: true,
    count: results.length,
    threshold: Number(threshold),
    results,
  });
});
