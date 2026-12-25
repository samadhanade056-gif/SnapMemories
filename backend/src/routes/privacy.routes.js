import { Router } from 'express';
import mongoose from 'mongoose';
import { Event } from '../models/Event.js';
import { Photo } from '../models/Photo.js';
import { Face } from '../models/Face.js';
import { FaceConsent } from '../models/FaceConsent.js';
import { deleteVectorsByEventId } from '../config/qdrant.js';
import { runBiometricRetentionSweep } from '../../jobs/biometricRetentionJob.js';
import { authorize, protect } from '../middleware/auth.js';
import { ApiError, asyncHandler } from '../middleware/errorHandler.js';

const router = Router();

router.use(protect);

/**
 * @route   DELETE /api/privacy/events/:eventId/biometric-data
 * @desc    Immediately purge all Qdrant face vectors, Face docs, and consent logs for an event
 * @access  Private (event owner | admin)
 */
router.delete(
  '/events/:eventId/biometric-data',
  authorize('photographer', 'admin'),
  asyncHandler(async (req, res) => {
    const { eventId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(eventId)) {
      throw new ApiError(400, 'Invalid event ID.');
    }

    const event = await Event.findById(eventId);
    if (!event) throw new ApiError(404, 'Event not found.');

    const isOwner = event.photographerId.toString() === req.user._id.toString();
    if (!isOwner && req.user.role !== 'admin') {
      throw new ApiError(403, 'You do not have permission to purge data for this event.');
    }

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

    return res.status(200).json({
      success: true,
      message: `All biometric vectors and consent records deleted for "${event.eventName}". Original wedding photos are preserved.`,
    });
  })
);

/**
 * @route   POST /api/privacy/retention/run
 * @desc    Manually trigger the automatic biometric deletion sweep (admin only)
 * @access  Private (admin)
 */
router.post(
  '/retention/run',
  authorize('admin'),
  asyncHandler(async (_req, res) => {
    const summary = await runBiometricRetentionSweep();
    return res.status(200).json({
      success: true,
      message: `Retention sweep completed (${summary.purgedEvents} event(s), ${summary.purgedFaces} face(s) purged).`,
      summary,
    });
  })
);

export default router;
