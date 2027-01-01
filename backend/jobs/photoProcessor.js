import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Event } from '../src/models/Event.js';
import { Photo } from '../src/models/Photo.js';
import { Face } from '../src/models/Face.js';
import {
  deleteVectorsByPhotoIds,
  isQdrantConfigured,
  upsertFaceVectors,
  vectorToBuffer,
} from '../src/config/qdrant.js';
import { detectAndEmbedPhoto } from '../src/services/aiClient.js';
import {
  broadcastEventAiProgress,
  emitPhotoProcessed,
} from '../src/config/socket.js';
import { getSignedPhotoUrls } from '../src/config/cloudinary.js';

async function syncEventAiStats(eventId) {
  const [agg] = await Photo.aggregate([
    { $match: { eventId: new mongoose.Types.ObjectId(eventId) } },
    {
      $group: {
        _id: null,
        totalPhotos: { $sum: 1 },
        aiProcessedCount: {
          $sum: { $cond: [{ $eq: ['$aiStatus', 'completed'] }, 1, 0] },
        },
        pendingCount: {
          $sum: {
            $cond: [{ $in: ['$aiStatus', ['pending', 'processing']] }, 1, 0],
          },
        },
      },
    },
  ]);

  const update = {
    totalPhotos: agg?.totalPhotos || 0,
    aiProcessedCount: agg?.aiProcessedCount || 0,
  };

  await Event.findByIdAndUpdate(eventId, update);
  return agg || { totalPhotos: 0, aiProcessedCount: 0, pendingCount: 0 };
}

/**
 * Core BullMQ job processor for a single wedding photo:
 * 1. Marks photo.aiStatus = 'processing'
 * 2. Calls FastAPI /detect-embed
 * 3. Replaces prior Face docs & Qdrant vectors (idempotent on retries!)
 * 4. Stores 512-d vectors in Qdrant with payload { eventId, photoId, faceId, bbox }
 * 5. Creates Face documents in MongoDB
 * 6. Marks photo.aiStatus = 'completed', photo.totalFaces = count
 * 7. On failure, marks photo.aiStatus = 'failed' and rethrows so BullMQ retries.
 */
export async function processPhotoJob(payload) {
  const { photoId } = payload || {};
  if (!photoId || !mongoose.Types.ObjectId.isValid(photoId)) {
    throw new Error(`Invalid photoId in job payload: ${photoId}`);
  }

  const photo = await Photo.findById(photoId);
  if (!photo) {
    console.warn(`[AI-WORKER] Photo ${photoId} no longer exists — skipping.`);
    return { skipped: true, reason: 'photo_not_found' };
  }

  await Photo.updateOne({ _id: photo._id }, { $set: { aiStatus: 'processing' } });

  try {
    const aiImageUrl =
      photo.publicId && !photo.publicId.startsWith('local:')
        ? getSignedPhotoUrls(photo, 600).imageUrl
        : photo.imageUrl;

    const aiResult = await detectAndEmbedPhoto({
      imageUrl: aiImageUrl,
      publicId: photo.publicId,
    });

    const detectedFaces = Array.isArray(aiResult?.faces) ? aiResult.faces : [];

    // Ensure idempotency on retry/reprocess by clearing previous face records & vectors
    await Promise.all([
      Face.deleteMany({ photoId: photo._id }),
      deleteVectorsByPhotoIds([photo._id.toString()]),
    ]);

    const faceDocs = [];
    const qdrantPoints = [];

    for (const face of detectedFaces) {
      if (!Array.isArray(face.embedding) || face.embedding.length !== 512) {
        continue;
      }

      const faceId = new mongoose.Types.ObjectId();
      const qdrantPointId = crypto.randomUUID();

      const useMongoVectors = !isQdrantConfigured();
      faceDocs.push({
        _id: faceId,
        eventId: photo.eventId,
        photoId: photo._id,
        photographerId: photo.photographerId,
        qdrantPointId,
        bbox: face.bbox,
        detScore: face.det_score || 0,
        qualityScore: face.quality_score || 0,
        embeddingBytes: useMongoVectors ? vectorToBuffer(face.embedding) : null,
      });

      qdrantPoints.push({
        id: qdrantPointId,
        vector: face.embedding,
        payload: {
          eventId: photo.eventId.toString(),
          photoId: photo._id.toString(),
          faceId: faceId.toString(),
          bbox: face.bbox,
        },
      });
    }

    if (qdrantPoints.length > 0) {
      await upsertFaceVectors(qdrantPoints);
      await Face.insertMany(faceDocs);
    }

    await Photo.updateOne(
      { _id: photo._id },
      {
        $set: {
          aiStatus: 'completed',
          totalFaces: faceDocs.length,
        },
      }
    );

    await syncEventAiStats(photo.eventId);

    const eventDoc = await Event.findById(photo.eventId).select('settings.privateOnlyYou').lean();
    const isPrivateOnlyYou = eventDoc?.settings?.privateOnlyYou !== false;

    const signed = getSignedPhotoUrls(photo);
    emitPhotoProcessed(
      photo.eventId,
      {
        eventId: photo.eventId.toString(),
        photoId: photo._id.toString(),
        aiStatus: 'completed',
        totalFaces: faceDocs.length,
        thumbnailUrl: signed.thumbnailUrl,
        imageUrl: signed.imageUrl,
      },
      { includeUrlsForGuests: !isPrivateOnlyYou }
    );
    broadcastEventAiProgress(photo.eventId);

    return {
      photoId: photo._id.toString(),
      eventId: photo.eventId.toString(),
      facesIndexed: faceDocs.length,
      skippedFaces: aiResult?.skipped_faces || 0,
    };
  } catch (err) {
    await Photo.updateOne(
      { _id: photo._id },
      { $set: { aiStatus: 'failed' } }
    );
    await syncEventAiStats(photo.eventId).catch(() => {});
    emitPhotoProcessed(photo.eventId, {
      eventId: photo.eventId.toString(),
      photoId: photo._id.toString(),
      aiStatus: 'failed',
      totalFaces: 0,
      error: err.message,
    });
    broadcastEventAiProgress(photo.eventId);
    console.error(`[AI-WORKER] Failed processing photo ${photoId}:`, err.message);
    throw err;
  }
}
