import mongoose from 'mongoose';
import { QdrantClient } from '@qdrant/js-client-rest';
import { Face } from '../models/Face.js';

export const FACES_COLLECTION = process.env.QDRANT_COLLECTION || 'snapmemories_faces';
export const FACE_VECTOR_SIZE = 512;
export const DEFAULT_SIMILARITY_THRESHOLD = Number(process.env.FACE_MATCH_THRESHOLD) || 0.75;

const isProduction = process.env.NODE_ENV === 'production';
const rawQdrantUrl = (process.env.QDRANT_URL || '').trim();
const qdrantUrl = rawQdrantUrl || (isProduction ? '' : 'http://127.0.0.1:6333');
const qdrantApiKey = process.env.QDRANT_API_KEY || undefined;

let client = null;
let collectionReady = false;
let warnedUnavailable = false;

function logUnavailableOnce(err) {
  if (!warnedUnavailable) {
    warnedUnavailable = true;
    console.warn(
      `[QDRANT] Unreachable at ${qdrantUrl} (${err?.message || err}). Start Qdrant to enable vector indexing & face search.`
    );
  }
}

export function isQdrantConfigured() {
  return Boolean(qdrantUrl);
}

export function getVectorStoreMode() {
  return isQdrantConfigured() ? 'qdrant' : 'mongodb';
}

export function vectorToBuffer(vec) {
  const f32 = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i += 1) {
    f32[i] = vec[i];
  }
  return Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
}

export function cosineSimilarityBuffer(queryVec, buf) {
  if (!buf || buf.byteLength !== FACE_VECTOR_SIZE * 4) return 0;
  let dot = 0;
  let normQ = 0;
  let normB = 0;
  for (let i = 0; i < FACE_VECTOR_SIZE; i += 1) {
    const q = queryVec[i];
    const b = buf.readFloatLE(i * 4);
    dot += q * b;
    normQ += q * q;
    normB += b * b;
  }
  const denom = Math.sqrt(normQ) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function getQdrantClient() {
  if (!client) {
    client = new QdrantClient({
      url: qdrantUrl,
      apiKey: qdrantApiKey,
      timeout: 15000,
    });
  }
  return client;
}

/**
 * Ensures the 512-d Cosine similarity collection exists with a payload index on `eventId`.
 */
export async function ensureFacesCollection() {
  if (!qdrantUrl) {
    // Zero-card fallback: MongoDB Atlas built-in vector storage on Face documents
    return mongoose.connection.readyState === 1;
  }
  if (collectionReady) return true;

  try {
    const qdrant = getQdrantClient();
    const { collections } = await qdrant.getCollections();
    const exists = collections.some((c) => c.name === FACES_COLLECTION);

    if (!exists) {
      await qdrant.createCollection(FACES_COLLECTION, {
        vectors: {
          size: FACE_VECTOR_SIZE,
          distance: 'Cosine',
        },
        optimizers_config: {
          indexing_threshold: 10000,
        },
      });
      console.log(
        `[QDRANT] Created collection "${FACES_COLLECTION}" (512-d, Cosine).`
      );
    }

    // Ensure payload index on eventId for fast event-isolated filtering
    await qdrant
      .createPayloadIndex(FACES_COLLECTION, {
        field_name: 'eventId',
        field_schema: 'keyword',
      })
      .catch(() => {
        // Index may already exist
      });

    // Optional photoId index for fast deletion on photo removal
    await qdrant
      .createPayloadIndex(FACES_COLLECTION, {
        field_name: 'photoId',
        field_schema: 'keyword',
      })
      .catch(() => {});

    collectionReady = true;
    warnedUnavailable = false;
    return true;
  } catch (err) {
    collectionReady = false;
    logUnavailableOnce(err);
    return false;
  }
}

/**
 * Upsert face embedding points into Qdrant.
 * Each point: { id: uuid, vector: number[512], payload: { eventId, photoId, faceId, bbox } }
 */
export async function upsertFaceVectors(points) {
  if (!Array.isArray(points) || points.length === 0) return { upserted: 0 };

  if (!isQdrantConfigured()) {
    // Vectors are persisted directly on MongoDB Face docs via embeddingBytes
    return { upserted: points.length, mode: 'mongodb' };
  }

  const ready = await ensureFacesCollection();
  if (!ready) {
    throw new Error(`Qdrant is unavailable at ${qdrantUrl}. Cannot store face vectors.`);
  }

  const qdrant = getQdrantClient();
  await qdrant.upsert(FACES_COLLECTION, {
    wait: true,
    points,
  });

  return { upserted: points.length };
}

/**
 * Delete all vectors belonging to the given photoId list.
 */
export async function deleteVectorsByPhotoIds(photoIds) {
  if (!Array.isArray(photoIds) || photoIds.length === 0) return;
  if (!isQdrantConfigured()) return; // MongoDB Face.deleteMany cleans embeddingBytes

  try {
    const ready = await ensureFacesCollection();
    if (!ready) return;

    const qdrant = getQdrantClient();
    await qdrant.delete(FACES_COLLECTION, {
      wait: true,
      filter: {
        must: [
          {
            key: 'photoId',
            match: { any: photoIds.map((id) => String(id)) },
          },
        ],
      },
    });
  } catch (err) {
    console.warn('[QDRANT] Failed to delete photo vectors:', err.message);
  }
}

/**
 * Delete all vectors scoped to an eventId.
 */
export async function deleteVectorsByEventId(eventId) {
  if (!eventId) return;
  if (!isQdrantConfigured()) return; // MongoDB Face.deleteMany cleans embeddingBytes

  try {
    const ready = await ensureFacesCollection();
    if (!ready) return;

    const qdrant = getQdrantClient();
    await qdrant.delete(FACES_COLLECTION, {
      wait: true,
      filter: {
        must: [
          {
            key: 'eventId',
            match: { value: String(eventId) },
          },
        ],
      },
    });
  } catch (err) {
    console.warn('[QDRANT] Failed to delete event vectors:', err.message);
  }
}

/**
 * Search faces inside a single event by selfie embedding.
 * - Filters strictly by eventId in Qdrant
 * - Applies configurable cosine similarity threshold
 * - Deduplicates by photoId keeping the highest match score
 * - Sorts descending by score
 */
export async function searchFacesByEmbedding({
  eventId,
  embedding,
  threshold = DEFAULT_SIMILARITY_THRESHOLD,
  limit = 100,
}) {
  if (!eventId) throw new Error('eventId is required for face search.');
  if (!Array.isArray(embedding) || embedding.length !== FACE_VECTOR_SIZE) {
    throw new Error(`embedding must be a ${FACE_VECTOR_SIZE}-d array.`);
  }

  if (!isQdrantConfigured()) {
    if (mongoose.connection.readyState !== 1) {
      throw new Error('MongoDB vector store is unavailable.');
    }
    const faces = await Face.find({
      eventId,
      embeddingBytes: { $ne: null },
    })
      .select('_id photoId bbox embeddingBytes')
      .lean();

    const bestByPhoto = new Map();
    const minScore = Number(threshold);
    for (const face of faces) {
      const rawBuf = Buffer.isBuffer(face.embeddingBytes)
        ? face.embeddingBytes
        : face.embeddingBytes?.buffer
          ? Buffer.from(
              face.embeddingBytes.buffer,
              face.embeddingBytes.byteOffset || 0,
              face.embeddingBytes.byteLength || face.embeddingBytes.length
            )
          : null;
      const score = cosineSimilarityBuffer(embedding, rawBuf);
      if (score < minScore) continue;
      const photoId = String(face.photoId);
      const existing = bestByPhoto.get(photoId);
      if (!existing || score > existing.score) {
        bestByPhoto.set(photoId, {
          photoId,
          faceId: String(face._id),
          bbox: face.bbox || null,
          score: Number(score.toFixed(4)),
        });
      }
    }

    return Array.from(bestByPhoto.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  const ready = await ensureFacesCollection();
  if (!ready) {
    throw new Error(`Qdrant is unavailable at ${qdrantUrl}.`);
  }

  const qdrant = getQdrantClient();
  const response = await qdrant.query(FACES_COLLECTION, {
    query: embedding,
    limit: Math.max(limit, 50),
    score_threshold: Number(threshold),
    with_payload: true,
    filter: {
      must: [
        {
          key: 'eventId',
          match: { value: String(eventId) },
        },
      ],
    },
  });

  const hits = Array.isArray(response) ? response : response?.points || [];

  // Deduplicate by photoId keeping the strongest matching face per photo
  const bestByPhoto = new Map();
  for (const hit of hits) {
    const photoId = hit.payload?.photoId;
    if (!photoId) continue;

    const existing = bestByPhoto.get(photoId);
    if (!existing || hit.score > existing.score) {
      bestByPhoto.set(photoId, {
        photoId: String(photoId),
        faceId: hit.payload?.faceId ? String(hit.payload.faceId) : null,
        bbox: hit.payload?.bbox || null,
        score: Number(hit.score.toFixed(4)),
      });
    }
  }

  return Array.from(bestByPhoto.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
