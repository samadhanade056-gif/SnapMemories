import { Event } from '../src/models/Event.js';
import { Photo } from '../src/models/Photo.js';
import { Face } from '../src/models/Face.js';
import { FaceConsent } from '../src/models/FaceConsent.js';
import { deleteVectorsByEventId } from '../src/config/qdrant.js';

const DEFAULT_RETENTION_DAYS = Number(process.env.BIOMETRIC_RETENTION_DAYS) || 30;
let retentionTimer = null;

/**
 * Deletes Qdrant face vectors, MongoDB Face records, and expired consent logs
 * for events past `BIOMETRIC_RETENTION_DAYS` after the event date (or expiryDate).
 * Original wedding photos remain safely stored unless deleted separately.
 */
export async function runBiometricRetentionSweep({ retentionDays = DEFAULT_RETENTION_DAYS } = {}) {
  const cutoffMs = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const cutoffDate = new Date(cutoffMs);

  const candidateEvents = await Event.find({
    biometricPurgedAt: null,
    $or: [
      { 'settings.expiryDate': { $ne: null, $lt: new Date() } },
      { eventDate: { $lt: cutoffDate } },
    ],
  }).select('_id eventName eventDate settings.expiryDate');

  let purgedEvents = 0;
  let purgedFaces = 0;

  for (const event of candidateEvents) {
    try {
      const faceCount = await Face.countDocuments({ eventId: event._id });
      await Promise.allSettled([
        deleteVectorsByEventId(event._id.toString()),
        Face.deleteMany({ eventId: event._id }),
        FaceConsent.deleteMany({ eventId: event._id }),
      ]);

      await Photo.updateMany(
        { eventId: event._id },
        { $set: { totalFaces: 0, aiStatus: 'pending' } }
      );
      await Event.updateOne(
        { _id: event._id },
        { $set: { aiProcessedCount: 0, biometricPurgedAt: new Date() } }
      );

      purgedEvents += 1;
      purgedFaces += faceCount;
      console.log(
        `[RETENTION] Purged biometric data for event "${event.eventName}" (${faceCount} faces removed).`
      );
    } catch (err) {
      console.error(`[RETENTION] Failed purging event ${event._id}:`, err.message);
    }
  }

  return { purgedEvents, purgedFaces, retentionDays };
}

export function startBiometricRetentionScheduler() {
  if (retentionTimer) return;
  const intervalMs = 24 * 60 * 60 * 1000; // Daily sweep
  retentionTimer = setInterval(() => {
    runBiometricRetentionSweep().catch((err) =>
      console.error('[RETENTION] Sweep error:', err.message)
    );
  }, intervalMs);
  if (retentionTimer.unref) retentionTimer.unref();
  console.log(
    `[RETENTION] Biometric auto-deletion policy active (${DEFAULT_RETENTION_DAYS} days post-event).`
  );
}

export function stopBiometricRetentionScheduler() {
  if (retentionTimer) {
    clearInterval(retentionTimer);
    retentionTimer = null;
  }
}
